import { describe, expect, it } from "vitest";
import {
  ExportSafetyError,
  assertNoHostPaths,
  findHostPaths,
  toPortablePath,
  verifyArtifactEntries,
} from "@effectspec/domain";

describe("export path safety", () => {
  it("detects Unix home paths", () => {
    const hits = findHostPaths('{"dir":"/home/alice/projects/effectspec/.effectspec/demo/run_1"}');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]).toContain("/home/alice");
  });

  it("detects macOS and Windows user paths", () => {
    expect(findHostPaths('"/Users/alice/demo/run_1"').length).toBeGreaterThan(0);
    expect(findHostPaths('"C:\\\\Users\\\\alice\\\\demo"').length).toBeGreaterThan(0);
  });

  it("accepts portable relative paths", () => {
    expect(findHostPaths('{"dir":".effectspec/demo/run_1"}')).toEqual([]);
    expect(findHostPaths('{"dir":"submission/evidence/run_1"}')).toEqual([]);
  });

  it("throws on host paths", () => {
    expect(() => assertNoHostPaths('{"dir":"/home/alice/x"}', "demo summary")).toThrow(
      ExportSafetyError,
    );
    expect(() => assertNoHostPaths('{"dir":".effectspec/x"}')).not.toThrow();
  });

  it("converts an absolute run directory to a portable path", () => {
    expect(toPortablePath("/repo", "/repo/.effectspec/demo/run_1")).toBe(
      ".effectspec/demo/run_1",
    );
    const outside = toPortablePath("/repo", "/elsewhere/run_1");
    expect(outside.startsWith("/")).toBe(false);
    expect(outside).toBe("../elsewhere/run_1");
  });

  it("accepts artifact entries whose hash and size match", async () => {
    const content = Buffer.from('{"a":1}');
    const result = await verifyArtifactEntries(
      [
        {
          path: "submission/a.json",
          sha256: "015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862",
          bytes: content.length,
        },
      ],
      async () => content,
    );
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("rejects hash and byte mismatches", async () => {
    const content = Buffer.from('{"a":1}');
    const hash = await verifyArtifactEntries(
      [{ path: "submission/a.json", sha256: "wrong", bytes: content.length }],
      async () => content,
    );
    expect(hash.ok).toBe(false);
    expect(hash.errors[0]).toContain("hash mismatch");

    const size = await verifyArtifactEntries(
      [
        {
          path: "submission/a.json",
          sha256: "015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862",
          bytes: 999,
        },
      ],
      async () => content,
    );
    expect(size.ok).toBe(false);
    expect(size.errors[0]).toContain("byte size mismatch");
  });

  it("reports missing artifact files", async () => {
    const result = await verifyArtifactEntries(
      [{ path: "submission/missing.json", sha256: "abc", bytes: 1 }],
      async () => {
        throw new Error("missing");
      },
    );
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("missing artifact");
  });
});
