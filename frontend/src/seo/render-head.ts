// Build-time only: a page's <head> as HTML (scripts/prerender.mjs).
import { canonicalURL, SITE_URL, type PageMeta } from "./head";
import type { SitePage } from "./pages";

const REPO = "https://github.com/gombit-dev/gombit";

export function renderHead(page: PageMeta | SitePage): string {
  const tags = [
    `<title>${escapeHTML(page.title)}</title>`,
    tag("meta", { name: "description", content: page.description }),
  ];
  if (page.noindex) {
    tags.push(tag("meta", { name: "robots", content: "noindex" }));
  }
  if (page.path) {
    const url = canonicalURL(page.path);
    const doc = "doc" in page ? page.doc : undefined;
    tags.push(
      tag("link", { rel: "canonical", href: url }),
      tag("meta", { property: "og:site_name", content: "Gombit" }),
      tag("meta", { property: "og:type", content: doc ? "article" : "website" }),
      tag("meta", { property: "og:title", content: page.title }),
      tag("meta", { property: "og:description", content: page.description }),
      tag("meta", { property: "og:url", content: url }),
      tag("meta", { property: "og:image", content: `${SITE_URL}/og.png` }),
      tag("meta", { property: "og:image:width", content: "1200" }),
      tag("meta", { property: "og:image:height", content: "630" }),
      tag("meta", { property: "og:image:alt", content: "Gombit: the batteries-included web framework for Go" }),
      tag("meta", { name: "twitter:card", content: "summary_large_image" }),
    );
    if (doc) {
      tags.push(tag("link", { rel: "alternate", type: "text/markdown", href: `${url}.md` }));
    }
    for (const data of structuredData(page as SitePage)) {
      tags.push(`<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`);
    }
  }
  return tags.join("\n    ");
}

function structuredData(page: SitePage): object[] {
  if (page.path === "/") {
    return [
      { "@context": "https://schema.org", "@type": "WebSite", name: "Gombit", url: `${SITE_URL}/` },
      {
        "@context": "https://schema.org",
        "@type": "SoftwareSourceCode",
        name: "Gombit",
        description: page.description,
        url: `${SITE_URL}/`,
        codeRepository: REPO,
        programmingLanguage: "Go",
        license: `${REPO}/blob/main/LICENSE`,
      },
    ];
  }
  if (!page.doc) {
    return [];
  }
  const url = canonicalURL(page.path);
  return [
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: page.doc.title,
      description: page.description,
      url,
      dateModified: page.lastmod,
      publisher: { "@type": "Organization", name: "Gombit", url: `${SITE_URL}/` },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Documentation", item: canonicalURL("/guide") },
        { "@type": "ListItem", position: 2, name: page.doc.title, item: url },
      ],
    },
  ];
}

function tag(name: string, attributes: Record<string, string>): string {
  const rendered = Object.entries(attributes).map(([key, value]) => `${key}="${escapeHTML(value)}"`);
  return `<${name} ${rendered.join(" ")} />`;
}

function escapeHTML(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
