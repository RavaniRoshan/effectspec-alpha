import {
  summarizeClaims,
  type FixtureName,
  type Report,
  type ScenarioResult,
  type VariantName,
} from "@effectspec/domain";
import {
  FixtureService,
  startFixtureHttpServer,
  type FixtureHttpServer,
  type StoredEffect,
} from "@effectspec/fixtures";
import { writeRunArtifacts, type ArtifactWriteResult } from "./artifacts.js";
import { buildContract } from "./contract.js";
import { FixtureClient } from "./http-client.js";
import { CORE_SCENARIOS, executeScenario, type ScenarioDefinition } from "./scenarios.js";

export interface RunOptions {
  fixture: FixtureName;
  variant: VariantName;
  seed: number;
  outDir: string;
  scenarioIds?: string[];
  validForHours?: number;
}

export interface RunOutcome extends ArtifactWriteResult {
  report: Report;
  contract: ReturnType<typeof buildContract>;
}

function makeRunId(fixture: FixtureName, variant: VariantName, seed: number): string {
  const stamp = Date.now().toString(36);
  return `run_${fixture}_${variant}_${seed}_${stamp}`;
}

export async function runSuite(options: RunOptions): Promise<RunOutcome> {
  const { fixture, variant, seed, outDir } = options;
  const scenarios = CORE_SCENARIOS.filter(
    (scenario) => !options.scenarioIds || options.scenarioIds.includes(scenario.id),
  );
  if (scenarios.length === 0) throw new Error("no scenarios selected");

  const server: FixtureHttpServer = await startFixtureHttpServer(
    new FixtureService(fixture, variant),
  );
  try {
    const client = new FixtureClient({
      url: server.url,
      controlToken: server.controlToken,
      operationId: server.service.operationId,
    });
    const discovery = await client.discover();
    const runId = makeRunId(fixture, variant, seed);
    const createdAt = new Date().toISOString();
    const validUntil = new Date(
      Date.now() + (options.validForHours ?? 24) * 60 * 60 * 1000,
    ).toISOString();

    const results: ScenarioResult[] = [];
    const allEvents: string[] = [];
    const oracle: StoredEffect[] = [];

    for (const definition of scenarios) {
      const executed = await executeScenario({
        runId,
        fixture,
        variant,
        seed,
        definition: definition as ScenarioDefinition,
        client,
      });
      results.push(executed.result);
      allEvents.push(...executed.result.events.map((event) => `${definition.id}:${event}`));
      oracle.push(...executed.ledger);
    }

    const f01 = results.find((result) => result.id === "F01");
    const f01r = results.find((result) => result.id === "F01R");
    if (f01 && f01r) {
      const repeatable = f01.normalizedDigest === f01r.normalizedDigest;
      f01r.predicateResults.push({
        predicate: "repeatability_digest_equal",
        expected: true,
        actual: repeatable,
        ok: repeatable,
      });
    }

    const contract = buildContract({
      discovery,
      fixture,
      variant,
      scenarios: results,
      seed,
      runId,
      createdAt,
      validUntil,
    });

    const completed = results.filter((result) => result.status === "completed").length;
    const claimSummary = summarizeClaims(contract.claims, {
      trusted: true,
      validUntil,
      now: createdAt,
    });

    const report: Report = {
      schemaVersion: "effectspec.report.v0.1",
      runId,
      runStatus: completed === results.length ? "completed" : "incomplete",
      scope: contract.scope,
      scenarios: results,
      claims: contract.claims,
      summary: {
        completed,
        verified: claimSummary.verified,
        failed: claimSummary.failed,
        unknown: claimSummary.unknown,
      },
      reproduction: [
        `npm run demo -- --seed ${seed}`,
        `effectspec run --fixture ${fixture} --version ${variant} --suite core --seed ${seed} --out ${outDir}`,
      ],
      limitations: contract.limitations,
      buildVersion: "0.1.0",
    };

    const artifacts = await writeRunArtifacts({
      outDir,
      runId,
      report,
      contract,
      events: allEvents,
      oracle,
    });

    return { ...artifacts, report, contract };
  } finally {
    await server.close();
  }
}
