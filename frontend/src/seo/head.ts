// Page metadata shared by the build-time prerender and the client. This module
// is in the landing bundle: keep the docs' titles and descriptions out of it
// (they are in pages.ts, which only lazy routes and the prerender import).
import { useEffect } from "react";

export const SITE_URL = "https://gombit.dev";

export type PageMeta = {
  /** The page's one path, without a trailing slash; absent for an error page. */
  path?: string;
  title: string;
  description: string;
  /** Kept out of search results. */
  noindex?: boolean;
};

export const landingMeta: PageMeta = {
  path: "/",
  title: "Gombit — Django for Go, the batteries-included web framework",
  description:
    "Gombit is a batteries-included web framework for Go: typed APIs, migrations, auth, background jobs, file storage, React, and a Django-style admin in one project.",
};

export const benchmarksMeta: PageMeta = {
  path: "/benchmarks",
  title: "Benchmarks — Gombit, the web framework for Go",
  description:
    "Throughput, latency and memory of Gombit next to other web stacks, measured on one host under fixed resource limits, with the method behind every number.",
};

export const notFoundMeta: PageMeta = {
  title: "Page not found — Gombit",
  description: "There is no page at this address on gombit.dev.",
  noindex: true,
};

export const appMeta: PageMeta = {
  title: "Example app — Gombit",
  description: "The example app behind gombit.dev.",
  noindex: true,
};

export function canonicalURL(path: string): string {
  return SITE_URL + path;
}

/**
 * Keep the document's head in step with client-side navigation. The first
 * page's head comes prerendered (scripts/prerender.mjs), so crawlers don't
 * depend on this. The Open Graph tags are not updated: only services that
 * fetch the URL read them, and those get the prerendered ones.
 */
export function useHead(meta: PageMeta): void {
  useEffect(() => {
    document.title = meta.title;
    setElement("meta", "name", "description", "content", meta.description);
    setElement("meta", "name", "robots", "content", meta.noindex ? "noindex" : undefined);
    setElement("link", "rel", "canonical", "href", meta.path ? canonicalURL(meta.path) : undefined);
  }, [meta]);
}

function setElement(tag: string, key: string, name: string, attribute: string, value: string | undefined) {
  let element = document.head.querySelector(`${tag}[${key}="${name}"]`);
  if (value === undefined) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement(tag);
    element.setAttribute(key, name);
    document.head.append(element);
  }
  element.setAttribute(attribute, value);
}
