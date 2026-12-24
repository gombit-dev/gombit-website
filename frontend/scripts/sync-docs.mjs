// Sync curated docs from the gombit framework repo into the website.
//
// gombit/docs/*.md is the single source of truth; this copies a curated set
// into src/content/docs/<slug>.md (committed, so the deploy is self-contained)
// and rewrites links: in-set doc links -> /guide/<slug>, everything else
// (source files, ADRs, repo-root files) -> github.com/gombit-dev/gombit blobs.
//
// Re-run after the framework docs change: `node scripts/sync-docs.mjs`
// (or `GOMBIT_DOCS_DIR=/path/to/gombit/docs node scripts/sync-docs.mjs`).
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const docsSrc = process.env.GOMBIT_DOCS_DIR ?? resolve(root, "../../gombit/docs");
const outDir = resolve(root, "src/content/docs");
const manifestPath = resolve(root, "src/content/docs-manifest.json");
const REPO = "https://github.com/gombit-dev/gombit";

// Canonical docs IA (DESIGN.md §5). source = filename in gombit/docs (no .md).
// description is what search results and link previews show under the title: say
// what the page helps with, in at most 160 characters.
const GROUPS = [
  {
    title: "Getting started",
    pages: [
      {
        slug: "installation",
        source: "installation",
        title: "Installation",
        description:
          "Install the gombit CLI on Linux, macOS or Windows: prerequisites (Go, Node, Atlas, a C toolchain), checking the install with gombit doctor, and troubleshooting.",
      },
      {
        slug: "tutorial",
        source: "tutorial",
        title: "Tutorial",
        description:
          "Build a task app with Gombit in about 45 minutes: a typed Go API, a migration, a generated TypeScript client, a React page, cookie login and the admin.",
      },
      {
        slug: "cli",
        source: "cli",
        title: "CLI",
        description:
          "Every gombit command and flag: new, dev, make resource, generate, db, openapi, client, worker, jobs, build --embed, doctor, upgrade and more.",
      },
    ],
  },
  {
    title: "Runtime",
    pages: [
      {
        slug: "configuration",
        source: "config",
        title: "Configuration",
        description:
          "Typed configuration for a Gombit app: environment variables, defaults per environment, validation, and how secrets are redacted.",
      },
      {
        slug: "lifecycle",
        source: "lifecycle",
        title: "Lifecycle",
        description:
          "How a Gombit app starts and stops: framework.New, OnStart and OnStop hooks, and graceful shutdown that drains requests in flight.",
      },
      {
        slug: "health",
        source: "health",
        title: "Health probes",
        description:
          "The /livez and /readyz probes every Gombit app serves, and what a load balancer or Kubernetes can rely on from each.",
      },
      {
        slug: "routing",
        source: "router",
        title: "Routing",
        description:
          "Register your own routes in a Gombit app, with typed Huma handlers or on the raw Gin engine, next to the routes the framework mounts.",
      },
      {
        slug: "logging",
        source: "logging",
        title: "Logging",
        description:
          "Structured logging in Gombit with Zap: levels, the JSON output on stderr, choosing another sink, and the database's log.",
      },
      {
        slug: "caching",
        source: "cache",
        title: "Caching",
        description:
          "One cache interface over in-memory and Redis stores in a Go app: get, set, delete and atomic counters, with TTLs and key namespaces.",
      },
      {
        slug: "storage",
        source: "storage",
        title: "Object storage",
        description:
          "Store files on local disk, in memory or in S3 behind one Go interface: streaming uploads, signed URLs, direct browser uploads and safe cleanup.",
      },
      {
        slug: "jobs",
        source: "jobs",
        title: "Background jobs",
        description:
          "Typed background jobs in Go over sync, in-memory or Redis queues: workers, retries with backoff, delayed and unique jobs, failed-job tools and metrics.",
      },
      {
        slug: "security",
        source: "security",
        title: "Security headers",
        description:
          "The security headers Gombit sets on API responses and HTML pages, including the Content-Security-Policy of each, and why they differ.",
      },
    ],
  },
  {
    title: "Data",
    pages: [
      {
        slug: "database",
        source: "database",
        title: "Database",
        description:
          "Use GORM with SQLite, PostgreSQL or MySQL in a Gombit app: drivers, pool defaults, how errors map to API responses, deletes, and what is tested on each.",
      },
      {
        slug: "migrations",
        source: "migrations",
        title: "Migrations",
        description:
          "Versioned SQL migrations generated from your GORM models with Atlas: make, review, apply, roll back, check and repair them with gombit db.",
      },
      {
        slug: "migration-safety",
        source: "migration-safety",
        title: "Migration safety",
        description:
          "Classify which migrations destroy data, record it in a manifest, and have a deployment verify it against the SQL before applying it.",
      },
      {
        slug: "validation",
        source: "validation",
        title: "Model validation & transactions",
        description:
          "Enforce domain rules once for both the API and the admin: model Validate hooks, transactions with app.Tx, and optimistic locking.",
      },
      {
        slug: "fields",
        source: "fields",
        title: "Field types",
        description:
          "The field types a Gombit model can have, from strings, enums and UUIDs to files and relations, with their constraints and make resource tokens.",
      },
    ],
  },
  {
    title: "Contract",
    pages: [
      {
        slug: "contract",
        source: "contract",
        title: "Contract & validation",
        description:
          "How Gombit types its HTTP API: Huma handlers, the data and error envelopes, validation tags, and how application errors map to status codes.",
      },
      {
        slug: "app-contract",
        source: "app-contract",
        title: "Application contract",
        description:
          "A machine-readable description of a Gombit app that a deployment platform or CI reads to build, health-check and migrate it.",
      },
      {
        slug: "openapi",
        source: "openapi",
        title: "OpenAPI",
        description:
          "Gombit emits OpenAPI 3.1 from your Go handlers: the live document, the interactive /docs page, and writing the spec to disk.",
      },
      {
        slug: "typescript-client",
        source: "client",
        title: "TypeScript client",
        description:
          "Generate TypeScript types and a typed fetch client from a Go API's OpenAPI document, and fail CI when the two drift apart.",
      },
    ],
  },
  {
    title: "Frontend",
    pages: [
      {
        slug: "frontend",
        source: "frontend",
        title: "React frontend",
        description:
          "The Vite, React and TypeScript app that gombit new writes: its layout, routing, forms, the generated API client, and how login works.",
      },
      {
        slug: "frontend-mui",
        source: "frontend-mui",
        title: "MUI preset",
        description:
          "Scaffold a Gombit frontend with Material UI: what --ui mui generates, how list and form pages look, and how it works with either auth mode.",
      },
      {
        slug: "deployment",
        source: "build",
        title: "Deployment",
        description:
          "Ship a Gombit app as a single Go binary with its React frontend embedded, or deploy the API and the frontend separately.",
      },
    ],
  },
  {
    title: "Auth & admin",
    pages: [
      {
        slug: "authentication",
        source: "auth",
        title: "Authentication & accounts",
        description:
          "Accounts in a Go app with Gombit: login and refresh tokens, sessions, email verification, password reset, MFA, OIDC sign-in, throttling and an audit trail.",
      },
      {
        slug: "authentication-cookie",
        source: "auth-cookie",
        title: "Cookie auth & CSRF",
        description:
          "HttpOnly cookie sessions with CSRF protection in Gombit: the threat model, the endpoints, webhook exemptions and configuration.",
      },
      {
        slug: "admin",
        source: "admin",
        title: "Admin",
        description:
          "A Django-style admin for Go: register a GORM model and get list, search, create, edit and delete pages at /admin/, with permissions and groups.",
      },
    ],
  },
  {
    title: "Testing",
    pages: [
      {
        slug: "fault-injection",
        source: "testing/fault-injection",
        title: "Fault injection & chaos",
        description:
          "How Gombit is tested against failing databases, dropped connections and dead dependencies, and how to run the fault and chaos suites.",
      },
    ],
  },
  {
    title: "Upgrading",
    pages: [
      {
        slug: "upgrade",
        source: "upgrade",
        title: "Upgrading Gombit",
        description:
          "Upgrade a Gombit app between framework versions: plan it with a dry run, apply it, then fix deprecated APIs, configuration and generated code.",
      },
      {
        slug: "upgrade-notes",
        source: "upgrade-notes",
        title: "Upgrade notes",
        description:
          "What each Gombit release asks of an app that upgrades to it: breaking changes, manual steps and new defaults, newest release first.",
      },
      {
        slug: "compatibility",
        source: "compatibility",
        title: "Compatibility policy",
        description:
          "What a Gombit release may change, how deprecations are announced, and how long upgrade rules and codemods are supported.",
      },
      {
        slug: "model-first-resources",
        source: "migration-model-first-resources",
        title: "Model-first resources (v0.2)",
        description:
          "Move resources with a hand-edited handler.go to the model-first layout, where the DTOs and CRUD handlers are generated from the model.",
      },
    ],
  },
];

const pages = GROUPS.flatMap((g) => g.pages);
const sourceToSlug = new Map(pages.map((p) => [`${p.source}.md`, p.slug]));

// Resolve a link target, relative to the page's directory under gombit/docs/
// ("" for docs/ itself, "testing" for docs/testing/), to a repo-root path.
// A target written from the repo root (`docs/...`) is taken as such.
function repoPath(target, pageDir = "") {
  const base = target.startsWith("docs/") ? "" : `docs/${pageDir ? `${pageDir}/` : ""}`;
  const parts = `${base}${target}`.split("/");
  const stack = [];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      // Refuse, rather than publish a plausible wrong path.
      if (stack.length === 0) {
        throw new Error(`sync-docs: link ${target} (from docs/${pageDir}) climbs above the repo root`);
      }
      stack.pop();
    } else stack.push(part);
  }
  return stack.join("/");
}

function rewriteLink(target, pageDir = "") {
  if (/^(https?:|mailto:|#)/.test(target)) return target;
  const [path, anchor = ""] = target.split("#");
  const suffix = anchor ? `#${anchor}` : "";
  const rp = repoPath(path, pageDir);
  const inDocs = rp.startsWith("docs/") ? rp.slice("docs/".length) : null;
  if (inDocs !== null && sourceToSlug.has(inDocs)) return `/guide/${sourceToSlug.get(inDocs)}${suffix}`;
  const kind = /\.[a-z0-9]+$/i.test(rp) ? "blob" : "tree";
  return `${REPO}/${kind}/main/${rp}${suffix}`;
}

// Rewrite markdown link targets, leaving code alone: a fenced block or an
// inline code span can hold `](...)` that is not a link (`db.F[T](x)`).
// Alternation order matters: a fence or code span is consumed whole before
// the link pattern can match inside it. As in CommonMark, a fence may be
// indented (list items), a code span closes on a backtick run of exactly its
// opener's length, and it never crosses a blank line — so a stray backtick
// stays literal instead of swallowing the links after it.
const CODE_OR_LINK =
  /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$|(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\2(?!`)|\]\(([^)]+)\)/gm;

function rewriteLinks(markdown, rewrite) {
  return markdown.replace(CODE_OR_LINK, (match, _fence, _ticks, target) =>
    target === undefined ? match : `](${rewrite(target)})`,
  );
}

function readIfExists(path) {
  return existsSync(path) ? readFileSync(path, "utf-8") : undefined;
}

function sync() {
  if (!existsSync(docsSrc)) {
    throw new Error(
      `sync-docs: gombit docs not found at ${docsSrc}. ` +
        `Set GOMBIT_DOCS_DIR to the gombit repo's docs/ directory.`,
    );
  }
  // A page keeps its date until its text changes, so the sitemap's lastmod is
  // the date of a real change and not of the last sync.
  const lastmod = new Map(
    pages.map((page) => [page.slug, { text: readIfExists(resolve(outDir, `${page.slug}.md`)) }]),
  );
  for (const page of JSON.parse(readIfExists(manifestPath) ?? "[]").flatMap((g) => g.pages)) {
    const previous = lastmod.get(page.slug);
    if (previous) previous.date = page.lastmod;
  }
  const today = new Date().toISOString().slice(0, 10);

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  for (const page of pages) {
    const raw = readFileSync(resolve(docsSrc, `${page.source}.md`), "utf-8");
    const pageDir = page.source.includes("/") ? page.source.slice(0, page.source.lastIndexOf("/")) : "";
    const rewritten = rewriteLinks(raw, (target) => rewriteLink(target, pageDir));
    writeFileSync(resolve(outDir, `${page.slug}.md`), rewritten);
    const previous = lastmod.get(page.slug);
    page.lastmod = previous.date && previous.text === rewritten ? previous.date : today;
  }

  const manifest = GROUPS.map((g) => ({
    title: g.title,
    pages: g.pages.map(({ slug, title, description, lastmod }) => ({ slug, title, description, lastmod })),
  }));
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

  console.log(`sync-docs: wrote ${pages.length} docs + manifest from ${docsSrc}`);
}

// README links are relative to the repo root (not docs/).
function rewriteReadmeLink(target) {
  if (/^(https?:|mailto:|#)/.test(target)) return target;
  const [path, anchor = ""] = target.split("#");
  const suffix = anchor ? `#${anchor}` : "";
  const clean = path.replace(/^\.\//, "");
  const kind = /\.[a-z0-9]+$/i.test(clean) ? "blob" : "tree";
  return `${REPO}/${kind}/main/${clean}${suffix}`;
}

// Extract the generated benchmark block from the framework README (between the
// benchmark-results markers) into a page. The numbers stay traceable to the
// drift-checked generator; we don't hand-edit them.
function syncBenchmarks() {
  const readmePath = resolve(docsSrc, "..", "README.md");
  if (!existsSync(readmePath)) {
    console.warn(`sync-docs: ${readmePath} not found; skipping benchmarks`);
    return;
  }
  const readme = readFileSync(readmePath, "utf-8");
  const startMark = "<!-- benchmark-results:start -->";
  const endMark = "<!-- benchmark-results:end -->";
  const start = readme.indexOf(startMark);
  const end = readme.indexOf(endMark);
  if (start === -1 || end === -1) {
    console.warn("sync-docs: benchmark markers not found in README; skipping benchmarks");
    return;
  }
  const block = readme
    .slice(start + startMark.length, end)
    .trim()
    .replace(CODE_OR_LINK, (match, _fence, _ticks, target) =>
      target === undefined ? match : `](${rewriteReadmeLink(target)})`,
    );
  writeFileSync(resolve(root, "src/content/benchmarks.md"), block + "\n");
  console.log("sync-docs: wrote benchmarks.md from README");
}

sync();
syncBenchmarks();
