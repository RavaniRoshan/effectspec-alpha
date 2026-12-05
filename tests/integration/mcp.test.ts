import { describe, expect, it } from "vitest";
import { observeViaMcp } from "@effectspec/runner";

describe("MCP fixture", () => {
  it("exercises real tools/list and tools/call over stdio", async () => {
    const observation = await observeViaMcp("refund", "unsafe-v1", `mcp-${Date.now()}`);
    expect(observation.tools).toEqual(["metadata", "read_outcome", "write"]);
    expect(observation.discovery.operationId).toBe("issue_refund");
    expect(observation.discovery.protocol).toBe("mcp");
    expect(observation.writeResult).toMatchObject({ status: "accepted" });
    expect(observation.readResult).toMatchObject({ found: true });
  }, 30_000);
});
