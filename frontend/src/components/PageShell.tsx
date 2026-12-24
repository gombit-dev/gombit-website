import type { ReactNode } from "react";
import { Link } from "react-router";

import "../styles/docs.css";

/** The header and column of a page outside the docs sidebar. */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="docs">
      <header className="docs-header">
        <div className="docs-header-inner">
          <Link to="/" className="docs-brand">Gombit</Link>
          <nav className="docs-topnav">
            <Link to="/guide">Docs</Link>
            {/* The server renders the release pages, so these are full loads. */}
            <a href="/releases">Releases</a>
            <a href="https://github.com/gombit-dev/gombit">GitHub</a>
          </nav>
        </div>
      </header>

      <div className="benchmarks-page">
        <article className="doc">{children}</article>
      </div>
    </div>
  );
}
