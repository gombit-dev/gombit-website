// The docs' navigation, titles and descriptions, without their contents.
import manifest from "./docs-manifest.json";

export type DocPage = { slug: string; title: string; description: string; lastmod: string };
export type DocGroup = { title: string; pages: DocPage[] };

export const docGroups: DocGroup[] = manifest;
export const flatDocs: DocPage[] = docGroups.flatMap((g) => g.pages);

export function findDoc(slug: string): DocPage | undefined {
  return flatDocs.find((page) => page.slug === slug);
}

export function docNav(slug: string): { prev?: DocPage; next?: DocPage } {
  const i = flatDocs.findIndex((p) => p.slug === slug);
  if (i === -1) return {};
  return { prev: flatDocs[i - 1], next: flatDocs[i + 1] };
}
