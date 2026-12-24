// Turn the client build into a page per URL. Runs after `vite build` (client)
// and `vite build --ssr` (server bundle) in the frontend `build` script, and
// writes into dist/:
//
//   index.html, guide/index.html, guide/<slug>/index.html, ...  every page of
//       src/seo/pages.ts, with its own markup and <head>
//   404.html              what the server answers for an unknown path
//   release-shell.html    the page internal/release/pages.go fills in
//   sitemap.xml, sitemap-pages.xml
//   llms.txt, guide/<slug>.md    the docs as markdown, for AI tools
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");

const site = await import(resolve(root, "dist-server/entry-server.js"));
const template = readFileSync(resolve(dist, "index.html"), "utf-8");
const manifest = JSON.parse(readFileSync(resolve(dist, ".vite/manifest.json"), "utf-8"));

const ROOT = '<div id="root"></div>';
const HEAD = /<!--head-->[\s\S]*<!--\/head-->/;
if (!template.includes(ROOT) || !HEAD.test(template)) {
  throw new Error("prerender: dist/index.html is missing the root element or the head markers");
}

function write(path, content) {
  const file = resolve(dist, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

// The stylesheets of a lazily loaded module. The client only asks for them once
// its script runs, which would show the prerendered page unstyled until then.
function stylesheets(module, seen = new Set()) {
  if (seen.has(module)) {
    return [];
  }
  seen.add(module);
  const chunk = manifest[module];
  if (!chunk) {
    throw new Error(`prerender: ${module} is not in the Vite manifest`);
  }
  // The entry's own stylesheets are in the template.
  if (chunk.isEntry) {
    return [];
  }
  return [...(chunk.css ?? []), ...(chunk.imports ?? []).flatMap((name) => stylesheets(name, seen))];
}

const lazyStyles = [...new Set(stylesheets("src/pages/DocsLayout.tsx"))]
  .map((href) => `\n    <link rel="stylesheet" href="/${href}">`)
  .join("");

// data-prerender names the route the markup is for: the client hydrates it only
// there, and renders from scratch anywhere else (see main.tsx).
function page(markup, head, route, styles = lazyStyles) {
  return template
    .replace(HEAD, () => head + styles)
    .replace(ROOT, () => `<div id="root" data-prerender="${route}">${markup}</div>`);
}

for (const meta of site.sitePages) {
  const html = page(
    await site.renderPage(meta.path),
    site.renderHead(meta),
    meta.path,
    meta.path === "/" ? "" : lazyStyles,
  );
  write(meta.path === "/" ? "index.html" : `${meta.path.slice(1)}/index.html`, html);
}
write("404.html", page(await site.renderPage("/404"), site.renderHead(site.notFoundMeta), "404"));

// The release pages are plain HTML: without the client's script, nothing
// renders over what the server puts here. The markers stay for the server.
write(
  "release-shell.html",
  page(await site.renderReleaseShell(), "<!--head--><!--/head-->", "releases").replace(
    /\s*<script type="module"[^>]*><\/script>/,
    "",
  ),
);

const xml = (body) => `<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`;
const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
write(
  "sitemap.xml",
  xml(
    `<sitemapindex ${NS}>\n` +
      ["sitemap-pages.xml", "sitemap-releases.xml"] // the server writes the second
        .map((name) => `  <sitemap><loc>${site.SITE_URL}/${name}</loc></sitemap>\n`)
        .join("") +
      "</sitemapindex>",
  ),
);
write(
  "sitemap-pages.xml",
  xml(
    `<urlset ${NS}>\n` +
      site.sitePages
        .map(({ path, lastmod }) => {
          const date = lastmod ? `<lastmod>${lastmod}</lastmod>` : "";
          return `  <url><loc>${site.SITE_URL}${path}</loc>${date}</url>\n`;
        })
        .join("") +
      "</urlset>",
  ),
);

// https://llmstxt.org
const llms = ["# Gombit", "", `> ${site.landingMeta.description}`];
for (const group of site.docGroups) {
  llms.push("", `## ${group.title}`, "");
  for (const doc of group.pages) {
    llms.push(`- [${doc.title}](${site.SITE_URL}/guide/${doc.slug}.md): ${doc.description}`);
    write(`guide/${doc.slug}.md`, site.getDocSource(doc.slug));
  }
}
write("llms.txt", llms.join("\n") + "\n");

// Build inputs, not part of the site.
rmSync(resolve(dist, ".vite"), { recursive: true, force: true });
rmSync(resolve(root, "dist-server"), { recursive: true, force: true });

console.log(`prerender: wrote ${site.sitePages.length} pages, 404.html, the sitemap and llms.txt`);
