// Check the built site (dist/) the way a search engine reads it: every URL in
// the sitemap is a page with its own title, description, canonical URL and h1,
// and no link inside the site goes nowhere. Run after `pnpm build`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://gombit.dev";
const dist = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
const read = (path) => readFileSync(resolve(dist, path), "utf-8");
const problems = [];
const check = (ok, message) => ok || problems.push(message);

// Paths the server answers and the build does not have.
const SERVED = /^\/(releases(\/[^/]+)?|sitemap-releases\.xml|admin\/?|login|app)$/;

const locs = (path) => [...read(path).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const fileFor = (path) => (path === "/" ? "index.html" : `${path.slice(1)}/index.html`);

const paths = locs("sitemap-pages.xml").map((url) => {
  check(url.startsWith(`${SITE}/`), `sitemap: ${url} is not on ${SITE}`);
  return url.slice(SITE.length);
});
check(paths.length > 30, `sitemap: only ${paths.length} pages`);
for (const url of locs("sitemap.xml")) {
  const path = url.slice(SITE.length);
  check(SERVED.test(path) || existsSync(resolve(dist, path.slice(1))), `sitemap index: ${url} does not exist`);
}
check(read("robots.txt").includes(`Sitemap: ${SITE}/sitemap.xml`), "robots.txt does not name the sitemap");

const pages = new Map();
for (const path of paths) {
  if (!existsSync(resolve(dist, fileFor(path)))) {
    problems.push(`${path}: in the sitemap, not in the build`);
    continue;
  }
  pages.set(path, read(fileFor(path)));
}

const only = (path, html, what, pattern) => {
  const found = [...html.matchAll(pattern)].map((m) => m[1]);
  check(found.length === 1, `${path}: ${found.length} × ${what}, want 1`);
  return found[0] ?? "";
};
const seen = new Map();
for (const [path, html] of pages) {
  const title = only(path, html, "<title>", /<title>([^<]*)<\/title>/g);
  const description = only(path, html, "description", /<meta name="description" content="([^"]*)"/g);
  const canonical = only(path, html, "canonical", /<link rel="canonical" href="([^"]*)"/g);
  only(path, html, "<h1>", /<h1[ >]([\s\S]*?)<\/h1>/g);
  check(canonical === SITE + path, `${path}: canonical is ${canonical}`);
  check(description.length >= 50, `${path}: description is too short`);
  check(!html.includes('content="noindex"'), `${path}: in the sitemap and noindex`);
  check(html.includes(`data-prerender="${path}"`), `${path}: not prerendered for its own route`);
  for (const text of [title, description]) {
    check(!seen.has(text), `${path}: same title or description as ${seen.get(text)}: ${text}`);
    seen.set(text, path);
  }
  // React streams a late part of a page into a hidden element and moves it with
  // an inline script, which the CSP blocks.
  check(!/<div hidden="" id="S:/.test(html), `${path}: content is hidden until a script runs`);
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(json);
    } catch (error) {
      problems.push(`${path}: structured data: ${error.message}`);
    }
  }
}

const notFound = read("404.html");
check(notFound.includes('content="noindex"') && notFound.includes("Page not found"), "404.html is not a noindex error page");
const shell = read("release-shell.html");
check(shell.includes("<!--head--><!--/head-->") && shell.includes("<!--release-content-->"), "release-shell.html has lost its markers");
check(!shell.includes('type="module"'), "release-shell.html loads the client");

// Broken links fail; so does a #section, except in synced docs, whose source is
// another repository: those are listed, to fix there.
const upstream = [];
const publicFiles = new Set(readdirSync(dist, { recursive: true }).map((name) => `/${name}`));
for (const [path, html] of [...pages, ["404.html", notFound], ["release-shell.html", shell]]) {
  for (const [, raw] of html.matchAll(/<a [^>]*?href="([^"]*)"/g)) {
    const href = raw.replace(/&amp;/g, "&");
    if (/^(https?:|mailto:)/.test(href)) continue;
    const [target, hash] = href.split("#");
    const to = target === "" ? path : target;
    if (!pages.has(to)) {
      check(SERVED.test(to) || publicFiles.has(to), `${path}: broken link to ${href}`);
      continue;
    }
    if (hash && !pages.get(to).includes(`id="${decodeURIComponent(hash)}"`)) {
      (path.startsWith("/guide/") ? upstream : problems).push(`${path}: no such section: ${href}`);
    }
  }
}

if (upstream.length > 0) {
  console.warn(`check-site: fix in gombit/docs:\n  ${[...new Set(upstream)].join("\n  ")}`);
}
if (problems.length > 0) {
  console.error(`check-site: ${problems.length} problems:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`check-site: ${pages.size} pages are fine`);
