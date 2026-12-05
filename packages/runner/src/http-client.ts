import type { Discovery, PublicRead } from "@effectspec/domain";
import type { StoredEffect } from "@effectspec/fixtures";
import type { WriteInput, WriteResponseBody } from "@effectspec/fixtures";

export interface WriteAttempt {
  transport: "response" | "lost" | "timeout" | "error";
  status?: number;
  body?: WriteResponseBody;
  error?: string;
}

export interface FixtureEndpoint {
  url: string;
  controlToken: string;
  operationId: string;
}

export class FixtureClient {
  constructor(private readonly endpoint: FixtureEndpoint) {}

  private namespaceHeaders(namespace: string): Record<string, string> {
    return {
      "content-type": "application/json",
      "x-effectspec-namespace": namespace,
    };
  }

  async discover(): Promise<Discovery> {
    const response = await fetch(`${this.endpoint.url}/openapi.json`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error(`discovery failed: ${response.status}`);
    const body = (await response.json()) as { "x-effectspec": Discovery };
    return body["x-effectspec"];
  }

  async write(namespace: string, input: WriteInput): Promise<WriteAttempt> {
    try {
      const response = await fetch(`${this.endpoint.url}/v1/${this.endpoint.operationId}`, {
        method: "POST",
        headers: this.namespaceHeaders(namespace),
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(2_000),
      });
      const body = (await response.json()) as WriteResponseBody;
      return { transport: "response", status: response.status, body };
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        return { transport: "timeout", error: "request_timeout" };
      }
      return { transport: "lost", error: "transport_failure" };
    }
  }

  async read(namespace: string, intentId: string, tick: number): Promise<PublicRead> {
    const response = await fetch(
      `${this.endpoint.url}/v1/outcomes/${encodeURIComponent(intentId)}`,
      {
        headers: { "x-effectspec-namespace": namespace },
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!response.ok) throw new Error(`read failed: ${response.status}`);
    const body = (await response.json()) as {
      found: boolean;
      intentId: string;
      target?: string;
      payloadDigest?: string;
      effectId?: string;
      observedTick?: number;
    };
    return {
      tick,
      intentId,
      found: body.found,
      effectId: body.effectId,
      target: body.target,
      payloadDigest: body.payloadDigest,
      observedTick: body.observedTick,
      status: response.status,
    } as PublicRead;
  }

  private async control(path: string, body?: unknown): Promise<unknown> {
    const response = await fetch(`${this.endpoint.url}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "x-effectspec-control": this.endpoint.controlToken,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error(`control failed: ${path} ${response.status}`);
    return response.json();
  }

  async reset(namespace: string): Promise<void> {
    await this.control("/__control/reset", { namespace });
  }

  async advance(namespace: string, ticks: number): Promise<{ pending: number }> {
    return (await this.control("/__control/advance", { namespace, ticks })) as { pending: number };
  }

  async ledger(namespace: string): Promise<StoredEffect[]> {
    const body = (await this.control(
      `/__control/ledger?namespace=${encodeURIComponent(namespace)}`,
    )) as { effects: StoredEffect[] };
    return body.effects;
  }

  async pending(namespace: string): Promise<number> {
    const body = (await this.control(
      `/__control/pending?namespace=${encodeURIComponent(namespace)}`,
    )) as { pending: number };
    return body.pending;
  }
}
