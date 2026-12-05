import type { FixtureName, VariantName } from "@effectspec/domain";

export interface FixtureDefinition {
  fixture: FixtureName;
  operationId: string;
  effectKind: string;
  targetField: string;
  payloadField: string;
  inputSchema: Record<string, unknown>;
  defaultDelta: number;
}

export const FIXTURE_DEFINITIONS: Record<FixtureName, FixtureDefinition> = {
  refund: {
    fixture: "refund",
    operationId: "issue_refund",
    effectKind: "refund",
    targetField: "accountId",
    payloadField: "amountCents",
    inputSchema: {
      type: "object",
      required: ["intentId", "key", "target", "payload"],
      properties: {
        intentId: { type: "string" },
        key: { type: "string" },
        target: { type: "string" },
        payload: {
          type: "object",
          required: ["amountCents"],
          properties: { amountCents: { type: "integer", minimum: 1 } },
        },
      },
    },
    defaultDelta: 0,
  },
  ticket: {
    fixture: "ticket",
    operationId: "create_ticket",
    effectKind: "ticket",
    targetField: "eventId",
    payloadField: "subject",
    inputSchema: {
      type: "object",
      required: ["intentId", "key", "target", "payload"],
      properties: {
        intentId: { type: "string" },
        key: { type: "string" },
        target: { type: "string" },
        payload: {
          type: "object",
          required: ["subject"],
          properties: { subject: { type: "string", minLength: 1 } },
        },
      },
    },
    defaultDelta: 1,
  },
  booking: {
    fixture: "booking",
    operationId: "create_booking",
    effectKind: "booking",
    targetField: "slotId",
    payloadField: "slot",
    inputSchema: {
      type: "object",
      required: ["intentId", "key", "target", "payload"],
      properties: {
        intentId: { type: "string" },
        key: { type: "string" },
        target: { type: "string" },
        payload: {
          type: "object",
          required: ["slot"],
          properties: { slot: { type: "string", minLength: 1 } },
        },
      },
    },
    defaultDelta: 1,
  },
};

export interface VariantBehavior {
  variant: VariantName;
  serviceVersion: string;
  dedupe: boolean;
  conflict: boolean;
  readLagTicks: number;
  keyRetentionTicks: number;
  annotations: Record<string, unknown>;
}

export const VARIANT_BEHAVIORS: Record<VariantName, VariantBehavior> = {
  "unsafe-v1": {
    variant: "unsafe-v1",
    serviceVersion: "unsafe-v1",
    dedupe: false,
    conflict: false,
    readLagTicks: 0,
    keyRetentionTicks: 1_000,
    annotations: {
      idempotent: true,
      note: "declared idempotent but duplicate writes are possible",
      "idempotency-key": "optional",
    },
  },
  "safe-v2": {
    variant: "safe-v2",
    serviceVersion: "safe-v2",
    dedupe: true,
    conflict: true,
    readLagTicks: 2,
    keyRetentionTicks: 1_000,
    annotations: {
      idempotent: true,
      "idempotency-key": "required",
      "consistency-model": "eventual",
    },
  },
  "regressed-v3": {
    variant: "regressed-v3",
    serviceVersion: "regressed-v3",
    dedupe: false,
    conflict: false,
    readLagTicks: 0,
    keyRetentionTicks: 1_000,
    annotations: {
      idempotent: true,
      note: "regressed build still declares idempotency",
    },
  },
};

export function assertFixtureName(value: string): FixtureName {
  if (value === "refund" || value === "ticket" || value === "booking") return value;
  throw new Error(`unknown fixture: ${value}`);
}

export function assertVariantName(value: string): VariantName {
  if (value === "unsafe-v1" || value === "safe-v2" || value === "regressed-v3") return value;
  throw new Error(`unknown variant: ${value}`);
}
