// Every indexable page the build prerenders. The sitemap, llms.txt and each
// page's <head> come from this list, so a page added here is in all of them.
// Release pages are not: the server renders those (internal/release/pages.go).
import { docGroups, type DocPage } from "../content/docs-nav";
import { benchmarksMeta, landingMeta, type PageMeta } from "./head";

export type SitePage = PageMeta & {
  path: string;
  /** Date of the last content change (YYYY-MM-DD), when it is known. */
  lastmod?: string;
  /** Set for a docs page. */
  doc?: DocPage;
};

export const docsIndexMeta: PageMeta = {
  path: "/guide",
  title: "Documentation — Gombit",
  description:
    "Guides and reference for Gombit, the web framework for Go: install it, follow the tutorial, then models, migrations, APIs, auth, jobs, the admin and deployment.",
};

export function docMeta(doc: DocPage): PageMeta & { path: string } {
  return {
    path: `/guide/${doc.slug}`,
    title: `${doc.title} — Gombit docs`,
    description: doc.description,
  };
}

export const sitePages: SitePage[] = [
  landingMeta as SitePage,
  docsIndexMeta as SitePage,
  ...docGroups.flatMap((group) => group.pages.map((doc) => ({ ...docMeta(doc), lastmod: doc.lastmod, doc }))),
  benchmarksMeta as SitePage,
];
