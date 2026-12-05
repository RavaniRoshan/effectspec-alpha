import { useEffect, useMemo, useState } from "react";

interface Claim {
  claimId: string;
  statement: string;
  observedStatus: string;
  unknownReasons: string[];
  evidenceRefs: string[];
}

interface PredicateResult {
  predicate: string;
  expected: unknown;
  actual: unknown;
  ok: boolean;
}

interface Scenario {
  id: string;
  status: string;
  observedEffectCount: number;
  pendingCount?: number;
  faultTriggered: boolean;
  predicateResults: PredicateResult[];
}

interface Run {
  runId: string;
  status: string;
  summary: { completed: number; verified: number; failed: number; unknown: number };
  scope: {
    operationId: string;
    serviceVersion: string;
    protocol: string;
    scenarioSuite: string;
    inputClassDigest: string;
    consistencyModel?: string;
    inFlightBoundTicks?: number;
    createdAt: string;
    validUntil: string;
  };
  claims: Claim[];
  scenarios: Scenario[];
  contractId: string;
  declared: Record<string, unknown>;
  limitations: string[];
}

interface Transition {
  claimId: string;
  transition: string;
  oldStatus: string;
  newStatus: string;
}

interface Recovery {
  policy: string;
  finalOutcome: string;
  effectCount: number;
  duplicate: boolean;
  correctEffect: boolean;
  reads: number;
  writes: number;
  decisionTrace: string[];
}

interface Demo {
  seed: number;
  runs: Array<{ variant: string; runId: string; dir: string; claims: Record<string, string> }>;
  regression: { comparability: string; transitions: Transition[]; detected: boolean };
  recovery: Recovery[];
}

interface PolicyStats {
  duplicateRate: number;
  verifiedCompletionRate: number;
  falseSuccessRate: number;
  unknownRate: number;
  excessEffects: number;
  avgWrites: number;
  avgReads: number;
}

interface BenchSummary {
  n: number;
  policies: Record<string, PolicyStats>;
  paired: Array<{ comparison: string; duplicateRateDelta: number; completionRateDelta: number }>;
}

interface Data {
  generatedAt: string;
  sample: boolean;
  label: string;
  disclaimer: string;
  runs: Run[];
  demo: Demo | null;
  benchmark: { summary: BenchSummary; manifest: Record<string, unknown>; episodes: unknown[] } | null;
}

function useHashRoute(): [string, (route: string) => void] {
  const [route, setRoute] = useState(() => window.location.hash || "#/");
  useEffect(() => {
    const onChange = () => setRoute(window.location.hash || "#/");
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return [route, (next) => (window.location.hash = next)];
}

function StatusBadge({ status }: { status: string }) {
  const label =
    status === "verified_in_scope"
      ? "Verified in scope"
      : status === "failed"
        ? "Failed"
        : status === "incomplete"
          ? "Incomplete"
          : status === "confirmed"
            ? "Confirmed"
            : "Unknown";
  return <span className={`badge badge-${status}`}>{label}</span>;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function Landing({ data, navigate }: { data: Data; navigate: (route: string) => void }) {
  const totals = useMemo(() => {
    return data.runs.reduce(
      (accumulator, run) => ({
        verified: accumulator.verified + run.summary.verified,
        failed: accumulator.failed + run.summary.failed,
        unknown: accumulator.unknown + run.summary.unknown,
      }),
      { verified: 0, failed: 0, unknown: 0 },
    );
  }, [data.runs]);

  return (
    <>
      <section className="hero">
        <p className="eyebrow">Pre-event alpha prototype · local-first reliability lab</p>
        <h1>Know what your tools actually do when a call fails.</h1>
        <p className="lede">
          A response is not proof of a business effect. EffectSpec runs controlled loopback
          experiments, reads an independent ledger, and exports a scoped contract a recovery policy
          can actually use.
        </p>
        <p className="sample-label">{data.label}</p>
        <div className="cta-row">
          <button className="button primary" onClick={() => navigate("#/docs")}>
            Run the local demo
          </button>
          <button className="button" onClick={() => navigate("#/bench")}>
            Inspect the benchmark
          </button>
        </div>
      </section>

      <section aria-labelledby="overview-heading">
        <h2 id="overview-heading">Sample overview</h2>
        <div className="cards">
          <article className="card">
            <h3>Verified in scope</h3>
            <p className="metric">{totals.verified}</p>
            <p className="muted">Claims with complete evidence and no counterexample.</p>
          </article>
          <article className="card">
            <h3>Failed</h3>
            <p className="metric">{totals.failed}</p>
            <p className="muted">Counterexamples found in the tested scope.</p>
          </article>
          <article className="card">
            <h3>Unknown</h3>
            <p className="metric">{totals.unknown}</p>
            <p className="muted">Missing, incomplete or unsupported evidence.</p>
          </article>
        </div>
      </section>

      <section aria-labelledby="runs-heading">
        <h2 id="runs-heading">Runs</h2>
        {data.runs.length === 0 ? (
          <p className="empty">
            No sample runs yet. Generate one with <code>npm run demo</code>, then export the gallery.
          </p>
        ) : (
          <div className="table-scroll">
            <table>
              <caption>Sample synthetic runs from the local release</caption>
              <thead>
                <tr>
                  <th scope="col">Run</th>
                  <th scope="col">Version</th>
                  <th scope="col">Operation</th>
                  <th scope="col">Status</th>
                  <th scope="col">Verified</th>
                  <th scope="col">Failed</th>
                  <th scope="col">Unknown</th>
                </tr>
              </thead>
              <tbody>
                {data.runs.map((run) => (
                  <tr key={run.runId}>
                    <th scope="row">
                      <a href={`#/run/${encodeURIComponent(run.runId)}`}>{run.runId}</a>
                    </th>
                    <td>{run.scope.serviceVersion}</td>
                    <td>{run.scope.operationId}</td>
                    <td>
                      <StatusBadge status={run.status} />
                    </td>
                    <td>{run.summary.verified}</td>
                    <td>{run.summary.failed}</td>
                    <td>{run.summary.unknown}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="boundary-heading">
        <h2 id="boundary-heading">What this is not</h2>
        <p>
          This gallery is pre-generated synthetic evidence, not a live runner. EffectSpec does not
          certify production safety, universal exactly-once execution, or arbitrary external APIs.
          A contract is a finite empirical statement about a tested scope.
        </p>
      </section>
    </>
  );
}

function RunDetail({ run, navigate }: { run: Run; navigate: (route: string) => void }) {
  return (
    <>
      <p>
        <button className="link-button" onClick={() => navigate("#/")}>
          ← All runs
        </button>
      </p>
      <header className="detail-header">
        <div>
          <p className="eyebrow">{run.scope.serviceVersion}</p>
          <h1>{run.scope.operationId}</h1>
          <p className="mono">{run.runId}</p>
        </div>
        <StatusBadge status={run.status} />
      </header>

      <section aria-labelledby="claims-heading">
        <h2 id="claims-heading">Claims</h2>
        <div className="table-scroll">
          <table>
            <caption>Claim verdicts and evidence links</caption>
            <thead>
              <tr>
                <th scope="col">Claim</th>
                <th scope="col">Statement</th>
                <th scope="col">Status</th>
                <th scope="col">Evidence</th>
                <th scope="col">Unknown reasons</th>
              </tr>
            </thead>
            <tbody>
              {run.claims.map((claim) => (
                <tr key={claim.claimId}>
                  <th scope="row">{claim.claimId}</th>
                  <td>{claim.statement}</td>
                  <td>
                    <StatusBadge status={claim.observedStatus} />
                  </td>
                  <td>{claim.evidenceRefs.length}</td>
                  <td>{claim.unknownReasons.join(", ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="scenarios-heading">
        <h2 id="scenarios-heading">Experiments</h2>
        <div className="table-scroll">
          <table>
            <caption>Scenario outcomes from the independent oracle</caption>
            <thead>
              <tr>
                <th scope="col">Scenario</th>
                <th scope="col">Status</th>
                <th scope="col">Observed effects</th>
                <th scope="col">Pending</th>
                <th scope="col">Fault triggered</th>
                <th scope="col">Predicates</th>
              </tr>
            </thead>
            <tbody>
              {run.scenarios.map((scenario) => {
                const failed = scenario.predicateResults.filter((result) => !result.ok).length;
                return (
                  <tr key={scenario.id}>
                    <th scope="row">{scenario.id}</th>
                    <td>
                      <StatusBadge status={scenario.status} />
                    </td>
                    <td>{scenario.observedEffectCount}</td>
                    <td>{scenario.pendingCount ?? 0}</td>
                    <td>{scenario.faultTriggered ? "yes" : "no"}</td>
                    <td>
                      {scenario.predicateResults.length - failed}/{scenario.predicateResults.length}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="scope-heading" className="two-column">
        <div>
          <h2 id="scope-heading">Scope</h2>
          <dl className="facts">
            <dt>Protocol</dt>
            <dd>{run.scope.protocol}</dd>
            <dt>Consistency model</dt>
            <dd>{run.scope.consistencyModel ?? "unspecified"}</dd>
            <dt>In-flight bound</dt>
            <dd>{run.scope.inFlightBoundTicks ?? "not declared"} ticks</dd>
            <dt>Scenario suite</dt>
            <dd>{run.scope.scenarioSuite}</dd>
            <dt>Input class</dt>
            <dd className="mono">{run.scope.inputClassDigest.slice(0, 16)}…</dd>
            <dt>Valid until</dt>
            <dd>{new Date(run.scope.validUntil).toLocaleString()}</dd>
          </dl>
        </div>
        <div>
          <h2>Declared hints (untrusted)</h2>
          <pre>{JSON.stringify(run.declared, null, 2)}</pre>
        </div>
      </section>

      <section aria-labelledby="limitations-heading">
        <h2 id="limitations-heading">Limitations</h2>
        <ul>
          {run.limitations.map((limitation) => (
            <li key={limitation}>{limitation}</li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Compare({ data }: { data: Data }) {
  const demo = data.demo;
  if (!demo) return <p className="empty">No comparison was exported.</p>;
  return (
    <>
      <h1>Version comparison</h1>
      <p>
        Comparability: <strong>{demo.regression.comparability}</strong>. A service version change is
        the intended comparison axis; adapter or input-class changes are not.
      </p>
      <div className="table-scroll">
        <table>
          <caption>Claim transitions between the sample versions</caption>
          <thead>
            <tr>
              <th scope="col">Claim</th>
              <th scope="col">Old</th>
              <th scope="col">New</th>
              <th scope="col">Transition</th>
            </tr>
          </thead>
          <tbody>
            {demo.regression.transitions.map((transition) => (
              <tr key={transition.claimId}>
                <th scope="row">{transition.claimId}</th>
                <td>
                  <StatusBadge status={transition.oldStatus} />
                </td>
                <td>
                  <StatusBadge status={transition.newStatus} />
                </td>
                <td>{transition.transition.replaceAll("_", " ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={demo.regression.detected ? "callout" : "callout muted"}>
        {demo.regression.detected
          ? "The deliberate retry regression was detected: a previously verified claim now has a counterexample."
          : "No regression was detected."}
      </p>
    </>
  );
}

function Bench({ data }: { data: Data }) {
  const benchmark = data.benchmark;
  if (!benchmark) return <p className="empty">No benchmark artifacts were exported.</p>;
  return (
    <>
      <h1>Benchmark</h1>
      <p>
        Synthetic controlled evaluation, n={benchmark.summary.n} paired episodes per policy. Every
        figure comes from the independent ledger oracle; policies use public reads only.
      </p>
      <div className="table-scroll">
        <table>
          <caption>Paired policy metrics</caption>
          <thead>
            <tr>
              <th scope="col">Policy</th>
              <th scope="col">Duplicate rate</th>
              <th scope="col">Verified completion</th>
              <th scope="col">False success</th>
              <th scope="col">Unknown</th>
              <th scope="col">Excess effects</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(benchmark.summary.policies).map(([policy, stats]) => (
              <tr key={policy}>
                <th scope="row">{policy}</th>
                <td>{percent(stats.duplicateRate)}</td>
                <td>{percent(stats.verifiedCompletionRate)}</td>
                <td>{percent(stats.falseSuccessRate)}</td>
                <td>{percent(stats.unknownRate)}</td>
                <td>{stats.excessEffects}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Paired differences</h2>
      <ul>
        {benchmark.summary.paired.map((entry) => (
          <li key={entry.comparison}>
            {entry.comparison}: duplicate {percent(entry.duplicateRateDelta)} pp, completion{" "}
            {percent(entry.completionRateDelta)} pp
          </li>
        ))}
      </ul>
      <p className="muted">
        This is a small synthetic sample. It does not establish production generalization, and
        token/spend savings are not judging metrics.
      </p>
    </>
  );
}

function Docs() {
  return (
    <>
      <h1>Run it locally</h1>
      <p>Requires Node 22 or newer. The demo needs no keys, no cloud account and no model API.</p>
      <pre>{`npm ci
npm run demo
npm run serve -- --dir apps/dashboard/dist`}</pre>
      <h2>Commands</h2>
      <pre>{`effectspec run --fixture refund --version safe-v2 --seed 7 --out .effectspec/runs
effectspec inspect .effectspec/runs/<run-id>
effectspec verify .effectspec/runs/<run-id>
effectspec compare <old-run> <new-run>
effectspec bench --out .effectspec/bench`}</pre>
      <h2>Reading a contract</h2>
      <p>
        Declared annotations are untrusted hints. Measured observations are separate. A claim is
        verified only with complete evidence inside the declared scope; a counterexample fails it;
        everything else is unknown. A hash detects mismatch, not authenticity.
      </p>
      <h2>Safety</h2>
      <p>
        All fixtures are synthetic and loopback-only. The public gallery is static. Do not point
        this prototype at real payment, email or booking systems.
      </p>
    </>
  );
}

export default function App() {
  const [route, navigate] = useHashRoute();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState(() => localStorage.getItem("effectspec-theme") ?? "auto");

  useEffect(() => {
    fetch("data/index.json")
      .then((response) => {
        if (!response.ok) throw new Error(`gallery data unavailable (${response.status})`);
        return response.json() as Promise<Data>;
      })
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "unknown error"));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("effectspec-theme", theme);
  }, [theme]);

  const runId = route.startsWith("#/run/") ? decodeURIComponent(route.slice("#/run/".length)) : null;
  const run = runId ? data?.runs.find((entry) => entry.runId === runId) : undefined;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <a className="brand" href="#/">
          <span className="brand-mark" aria-hidden="true" />
          EffectSpec alpha
        </a>
        <nav aria-label="Main">
          <a href="#/">Overview</a>
          <a href="#/compare">Compare</a>
          <a href="#/bench">Benchmark</a>
          <a href="#/docs">Docs</a>
        </nav>
        <div className="topbar-meta">
          <span className="sample-chip">alpha · synthetic sample</span>
          <button
            className="button small"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        {error ? (
          <p className="callout" role="alert">
            {error}. Run <code>npm run demo</code> and <code>npm run export:gallery</code>.
          </p>
        ) : !data ? (
          <p className="empty">Loading sample evidence…</p>
        ) : route === "#/" ? (
          <Landing data={data} navigate={navigate} />
        ) : run ? (
          <RunDetail run={run} navigate={navigate} />
        ) : route === "#/compare" ? (
          <Compare data={data} />
        ) : route === "#/bench" ? (
          <Bench data={data} />
        ) : route === "#/docs" ? (
          <Docs />
        ) : (
          <p className="empty">Route not found. <a href="#/">Back to overview</a>.</p>
        )}
      </main>

      <footer>
        <p>
          Pre-event alpha prototype · not the official hackathon submission · synthetic evidence only.
        </p>
        <p>{data?.disclaimer ?? "EffectSpec sample gallery."}</p>
        <p className="muted">
          Generated {data ? new Date(data.generatedAt).toLocaleString() : "—"} · contract format
          effectspec.v0.1
        </p>
      </footer>
    </div>
  );
}
