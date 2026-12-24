import { useEffect, useMemo, type MouseEvent } from "react";
import { Link, useLocation, useNavigate, useNavigationType, useParams } from "react-router";

import { getDocSource } from "../content/docs";
import { docNav, findDoc, type DocPage } from "../content/docs-nav";
import { renderMarkdown } from "../content/markdown";
import { useHead } from "../seo/head";
import { docMeta } from "../seo/pages";
import { NotFound } from "./NotFoundPage";

export function DocsPage() {
  const { slug = "" } = useParams();
  const doc = findDoc(slug);
  const source = getDocSource(slug);

  if (!doc || source === undefined) {
    return (
      <article className="doc">
        <NotFound />
      </article>
    );
  }
  return <Doc key={slug} doc={doc} source={source} />;
}

function Doc({ doc, source }: { doc: DocPage; source: string }) {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const navigationType = useNavigationType();
  const meta = useMemo(() => docMeta(doc), [doc]);
  const html = useMemo(() => renderMarkdown(source), [source]);
  const { prev, next } = docNav(doc.slug);
  useHead(meta);

  // A client-side navigation neither goes to the link's section nor starts the
  // new page at its top. Back and forward keep the browser's own position.
  useEffect(() => {
    if (hash) {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
    } else if (navigationType === "PUSH") {
      window.scrollTo(0, 0);
    }
  }, [hash, navigationType]);

  // Keep in-app doc links (rewritten to /guide/... by sync-docs) as SPA
  // navigations instead of full reloads; leave anchors and external links alone.
  function onClick(event: MouseEvent<HTMLDivElement>) {
    const anchor = (event.target as HTMLElement).closest("a");
    const href = anchor?.getAttribute("href");
    if (!href || !href.startsWith("/guide/") || event.metaKey || event.ctrlKey) {
      return;
    }
    event.preventDefault();
    navigate(href);
  }

  return (
    <article className="doc">
      {/* Content is our own trusted framework docs, synced from the gombit repo. */}
      <div className="doc-body" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
      <nav className="doc-pager">
        {prev ? <Link to={`/guide/${prev.slug}`}>← {prev.title}</Link> : <span />}
        {next ? <Link to={`/guide/${next.slug}`}>{next.title} →</Link> : <span />}
      </nav>
    </article>
  );
}
