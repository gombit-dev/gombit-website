import { Link } from "react-router";

import { PageShell } from "../components/PageShell";
import { notFoundMeta, useHead } from "../seo/head";

export function NotFound() {
  useHead(notFoundMeta);
  return (
    <div className="doc-body">
      <h1>Page not found</h1>
      <p>
        There is no page at this address. Try the <Link to="/guide">documentation</Link> or the{" "}
        <a href="/">home page</a>.
      </p>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <PageShell>
      <NotFound />
    </PageShell>
  );
}
