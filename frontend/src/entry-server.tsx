import { StrictMode, type ReactNode } from "react";
import { prerender } from "react-dom/static";
import { StaticRouter } from "react-router";

import { ApiClientContext, type ApiClient } from "./api/client";
import { AppRoutes } from "./app/router";
import { ReleaseShell } from "./pages/ReleaseShell";

export { getDocSource } from "./content/docs";
export { docGroups } from "./content/docs-nav";
export { landingMeta, notFoundMeta, SITE_URL } from "./seo/head";
export { sitePages } from "./seo/pages";
export { renderHead } from "./seo/render-head";

/**
 * Build-time prerender of the site's pages to static HTML (scripts/prerender.mjs),
 * so a response carries the page's real content, for crawlers that don't run
 * JavaScript and for first paint, and the client hydrates it.
 *
 * ReleasesSection needs an ApiClientContext but only touches the client inside
 * an effect, which does not run here, so a stub is enough: the release list
 * renders its loading state and fills in on the client. The markup must match
 * the client's first render of the same path for hydration to line up.
 */
export function renderPage(path: string): Promise<string> {
  return renderToHTML(
    <ApiClientContext.Provider value={{} as ApiClient}>
      <StaticRouter location={path}>
        <AppRoutes />
      </StaticRouter>
    </ApiClientContext.Provider>,
  );
}

/** The page around server-rendered release notes; see ReleaseShell. */
export function renderReleaseShell(): Promise<string> {
  return renderToHTML(
    <StaticRouter location="/releases">
      <ReleaseShell />
    </StaticRouter>,
  );
}

async function renderToHTML(node: ReactNode): Promise<string> {
  const errors: unknown[] = [];
  const { prelude } = await prerender(<StrictMode>{node}</StrictMode>, {
    // Keep lazy routes inline. React otherwise moves a large one to a hidden
    // element that an inline script puts in place, and the CSP blocks that.
    progressiveChunkSize: Number.POSITIVE_INFINITY,
    onError: (error) => void errors.push(error),
  });
  const html = await new Response(prelude).text();
  if (errors.length > 0) {
    throw errors[0];
  }
  return html;
}
