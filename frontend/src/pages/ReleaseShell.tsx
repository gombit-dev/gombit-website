import { PageShell } from "../components/PageShell";

/**
 * The page the server puts release notes into (internal/release/pages.go). The
 * build prerenders it to dist/release-shell.html; it is not a client route.
 */
export function ReleaseShell() {
  return (
    <PageShell>
      <div className="doc-body" dangerouslySetInnerHTML={{ __html: "<!--release-content-->" }} />
    </PageShell>
  );
}
