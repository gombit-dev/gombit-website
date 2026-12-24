import { Marked } from "marked";

// GitHub's rule for a heading's id. The docs are written for GitHub, and their
// #section links use these.
function slugify(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-");
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

/** Render trusted markdown (our own docs), with GitHub's ids on the headings. */
export function renderMarkdown(source: string): string {
  const seen = new Map<string, number>();
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const text = html.replace(/<[^>]*>/g, "").replace(/&(amp|lt|gt|quot|#39);/g, (_, name: string) => entities[name]);
        const slug = slugify(text);
        const repeats = seen.get(slug) ?? 0;
        seen.set(slug, repeats + 1);
        return `<h${depth} id="${repeats === 0 ? slug : `${slug}-${repeats}`}">${html}</h${depth}>\n`;
      },
    },
  });
  return marked.parse(source) as string;
}
