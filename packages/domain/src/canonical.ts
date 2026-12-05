import { createHash } from "node:crypto";

export class CanonicalizationError extends Error {}

export function normalizeForCanonicalJson(value: unknown): unknown {
  if (value === null) return null;
  const type = typeof value;
  if (type === "string" || type === "boolean") return value;
  if (type === "number") {
    if (!Number.isFinite(value as number)) {
      throw new CanonicalizationError("non-finite number is not canonical");
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeForCanonicalJson(entry));
  }
  if (type === "object") {
    const record = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const entry = record[key];
      if (entry === undefined) continue;
      output[key] = normalizeForCanonicalJson(entry);
    }
    return output;
  }
  throw new CanonicalizationError(`unsupported value type: ${type}`);
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalizeForCanonicalJson(value));
}

export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

export function digestOf(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function normalizeJsonText(text: string): string {
  return canonicalJson(JSON.parse(text) as unknown);
}

export function verifyFileDigest(text: string, expectedHex: string): boolean {
  return sha256Hex(text) === expectedHex;
}
