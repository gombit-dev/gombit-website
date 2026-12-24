// Markdown bodies are synced from the gombit repo (scripts/sync-docs.mjs) and
// bundled at build time.
const files = import.meta.glob("./docs/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const bySlug = new Map<string, string>();
for (const [path, content] of Object.entries(files)) {
  const slug = path.split("/").pop()!.replace(/\.md$/, "");
  bySlug.set(slug, content);
}

export function getDocSource(slug: string): string | undefined {
  return bySlug.get(slug);
}
