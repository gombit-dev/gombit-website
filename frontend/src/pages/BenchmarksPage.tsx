import { useMemo } from "react";

import { PageShell } from "../components/PageShell";
import benchmarksMd from "../content/benchmarks.md?raw";
import { renderMarkdown } from "../content/markdown";
import { benchmarksMeta, useHead } from "../seo/head";

const REPO = "https://github.com/gombit-dev/gombit";

export function BenchmarksPage() {
  useHead(benchmarksMeta);
  const html = useMemo(() => renderMarkdown(benchmarksMd), []);

  return (
    <PageShell>
      <h1>Performance</h1>
      <p className="doc-lede">
        We benchmark Gombit because framework overhead should be measurable — not to
        win a cross-language leaderboard. The figures below are a same-host, closed-loop
        snapshot under fixed resource limits, generated from the framework repo and
        drift-checked in CI. Read the methodology before citing any of them.
      </p>
      {/* Trusted, generated benchmark tables synced from the gombit README. */}
      <div className="doc-body" dangerouslySetInnerHTML={{ __html: html }} />
      <p className="benchmarks-more">
        <a href={`${REPO}/blob/main/benchmarks/docs/methodology.md`}>
          Read the full benchmark methodology →
        </a>
      </p>
    </PageShell>
  );
}
