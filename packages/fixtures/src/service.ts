import {
  digestOf,
  sha256Hex,
  type Discovery,
  type Effect,
  type FaultMode,
  type FixtureName,
  type Protocol,
  type VariantName,
} from "@effectspec/domain";
import { z } from "zod";
import { Ledger, type StoredEffect } from "./ledger.js";
import { FIXTURE_DEFINITIONS, VARIANT_BEHAVIORS } from "./operations.js";

export const FaultRequestSchema = z.object({
  mode: z.enum([
    "normal",
    "lost_after_commit",
    "timeout_before_commit",
    "late_commit",
    "timeout_no_commit",
  ]),
  lateTicks: z.number().int().nonnegative().optional(),
  readLagTicks: z.number().int().nonnegative().optional(),
});
export type FaultRequest = z.infer<typeof FaultRequestSchema>;

export const WriteInputSchema = z.object({
  intentId: z.string().min(1).max(128),
  key: z.string().min(1).max(256),
  target: z.string().min(1).max(128),
  payload: z.record(z.string(), z.unknown()),
  fault: FaultRequestSchema.optional(),
});
export type WriteInput = z.infer<typeof WriteInputSchema>;

export interface WriteResponseBody {
  status: "accepted" | "deduplicated" | "conflict";
  intentId: string;
  target: string;
  payloadDigest: string;
  effectId?: string;
  observedTick: number;
  message?: string;
}

export type WriteResult =
  | {
      kind: "response";
      status: number;
      body: WriteResponseBody;
      committed: boolean;
      effectId?: string;
      faultTriggered: boolean;
    }
  | {
      kind: "destroy";
      committed: boolean;
      effectId?: string;
      faultTriggered: true;
      scheduledTick?: number;
    };

export interface ReadResult {
  status: number;
  body: {
    found: boolean;
    intentId: string;
    target?: string;
    payloadDigest?: string;
    effectId?: string;
    observedTick: number;
  };
}

function validatePayload(fixture: FixtureName, payload: Record<string, unknown>): string | undefined {
  if (fixture === "refund") {
    const amount = payload.amountCents;
    if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1) {
      return "payload.amountCents must be a positive integer";
    }
    return undefined;
  }
  if (fixture === "ticket") {
    const subject = payload.subject;
    if (typeof subject !== "string" || subject.length === 0) {
      return "payload.subject must be a non-empty string";
    }
    return undefined;
  }
  const slot = payload.slot;
  if (typeof slot !== "string" || slot.length === 0) {
    return "payload.slot must be a non-empty string";
  }
  return undefined;
}

export class FixtureService {
  readonly fixture: FixtureName;
  readonly variant: VariantName;
  readonly ledger = new Ledger();
  private readonly behavior;

  constructor(fixture: FixtureName, variant: VariantName) {
    this.fixture = fixture;
    this.variant = variant;
    this.behavior = VARIANT_BEHAVIORS[variant];
  }

  get operationId(): string {
    return FIXTURE_DEFINITIONS[this.fixture].operationId;
  }

  get serviceVersion(): string {
    return this.behavior.serviceVersion;
  }

  reset(namespace: string): void {
    this.ledger.reset(namespace);
  }

  advance(namespace: string, ticks: number): void {
    this.ledger.advance(namespace, ticks);
  }

  pendingCount(namespace: string): number {
    return this.ledger.pendingCount(namespace);
  }

  effects(namespace: string): StoredEffect[] {
    return this.ledger.effectsFor(namespace);
  }

  discover(protocol: Protocol): Discovery {
    const definition = FIXTURE_DEFINITIONS[this.fixture];
    const schemaDigest = digestOf({
      operationId: definition.operationId,
      inputSchema: definition.inputSchema,
      annotations: this.behavior.annotations,
      serviceVersion: this.behavior.serviceVersion,
    });
    return {
      providerId: "effectspec.fixtures",
      operationId: definition.operationId,
      protocol,
      protocolVersion: protocol === "http" ? "http/1.1" : "mcp/1.0",
      serviceVersion: this.behavior.serviceVersion,
      schemaDigest,
      declaredAnnotations: this.behavior.annotations,
      inputSchema: definition.inputSchema,
      publicReadCapabilities: ["read_outcome"],
      observedAt: new Date().toISOString(),
    };
  }

  private buildEffect(namespace: string, input: WriteInput, payloadDigest: string): Effect {
    const definition = FIXTURE_DEFINITIONS[this.fixture];
    const effectId = this.ledger.nextEffectId(namespace);
    const delta =
      this.fixture === "refund"
        ? (input.payload.amountCents as number)
        : definition.defaultDelta;
    return {
      effectId,
      operationId: definition.operationId,
      correlationId: input.intentId,
      keyHash: sha256Hex(input.key),
      payloadDigest,
      kind: definition.effectKind,
      target: input.target,
      delta,
      logicalTick: this.ledger.currentTick(namespace),
      requestId: `req_${effectId}`,
    };
  }

  write(namespace: string, input: WriteInput): WriteResult {
    const validationError = validatePayload(this.fixture, input.payload);
    if (validationError) {
      return {
        kind: "response",
        status: 400,
        body: {
          status: "conflict",
          intentId: input.intentId,
          target: input.target,
          payloadDigest: "",
          observedTick: this.ledger.currentTick(namespace),
          message: validationError,
        },
        committed: false,
        faultTriggered: Boolean(input.fault && input.fault.mode !== "normal"),
      };
    }

    const payloadDigest = digestOf({
      operationId: this.operationId,
      target: input.target,
      payload: input.payload,
    });
    const fault = input.fault ?? { mode: "normal" as FaultMode };
    const faultTriggered = fault.mode !== "normal";
    const readLagTicks = fault.readLagTicks ?? this.behavior.readLagTicks;

    if (this.behavior.dedupe) {
      const existing = this.ledger.findAnyByKey(namespace, sha256Hex(input.key));
      if (existing) {
        if (existing.payloadDigest === payloadDigest) {
          return {
            kind: "response",
            status: 200,
            body: {
              status: "deduplicated",
              intentId: input.intentId,
              target: input.target,
              payloadDigest,
              effectId: existing.effectId,
              observedTick: this.ledger.currentTick(namespace),
            },
            committed: false,
            effectId: existing.effectId,
            faultTriggered,
          };
        }
        if (this.behavior.conflict) {
          return {
            kind: "response",
            status: 409,
            body: {
              status: "conflict",
              intentId: input.intentId,
              target: input.target,
              payloadDigest,
              observedTick: this.ledger.currentTick(namespace),
              message: "same key with a different payload",
            },
            committed: false,
            faultTriggered,
          };
        }
      }
    }

    const effect = this.buildEffect(namespace, input, payloadDigest);

    if (fault.mode === "timeout_before_commit" || fault.mode === "timeout_no_commit") {
      return {
        kind: "destroy",
        committed: false,
        faultTriggered: true,
      };
    }

    if (fault.mode === "lost_after_commit") {
      const stored = this.ledger.appendEffect(namespace, effect, payloadDigest, readLagTicks);
      return {
        kind: "destroy",
        committed: true,
        effectId: stored.effectId,
        faultTriggered: true,
      };
    }

    if (fault.mode === "late_commit") {
      const lateTicks = fault.lateTicks ?? 5;
      const atTick = this.ledger.currentTick(namespace) + lateTicks;
      const stored = this.ledger.scheduleEffect(
        namespace,
        effect,
        payloadDigest,
        readLagTicks,
        atTick,
      );
      return {
        kind: "destroy",
        committed: true,
        effectId: stored.effectId,
        faultTriggered: true,
        scheduledTick: atTick,
      };
    }

    const stored = this.ledger.appendEffect(namespace, effect, payloadDigest, readLagTicks);
    return {
      kind: "response",
      status: 200,
      body: {
        status: "accepted",
        intentId: input.intentId,
        target: input.target,
        payloadDigest,
        effectId: stored.effectId,
        observedTick: this.ledger.currentTick(namespace),
      },
      committed: true,
      effectId: stored.effectId,
      faultTriggered,
    };
  }

  read(namespace: string, intentId: string): ReadResult {
    const effect = this.ledger.findVisibleByIntent(namespace, intentId);
    if (!effect) {
      return {
        status: 200,
        body: { found: false, intentId, observedTick: this.ledger.currentTick(namespace) },
      };
    }
    return {
      status: 200,
      body: {
        found: true,
        intentId,
        target: effect.target,
        payloadDigest: effect.payloadDigest,
        effectId: effect.effectId,
        observedTick: this.ledger.currentTick(namespace),
      },
    };
  }
}
