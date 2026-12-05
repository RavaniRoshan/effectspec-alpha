import { describe, expect, it } from "vitest";
import {
  CanonicalizationError,
  canonicalJson,
  digestOf,
  normalizeJsonText,
  sha256Hex,
} from "@effectspec/domain";

describe("canonical JSON", () => {
  it("sorts object keys consistently", () => {
    expect(canonicalJson({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
  });

  it("produces the same digest regardless of insertion order", () => {
    expect(digestOf({ a: 1, b: { d: 4, c: 3 } })).toBe(
      digestOf({ b: { c: 3, d: 4 }, a: 1 }),
    );
  });

  it("distinguishes different values", () => {
    expect(digestOf({ amount: 1 })).not.toBe(digestOf({ amount: 2 }));
  });

  it("rejects non-finite numbers", () => {
    expect(() => canonicalJson({ value: Number.POSITIVE_INFINITY })).toThrow(
      CanonicalizationError,
    );
    expect(() => canonicalJson({ value: Number.NaN })).toThrow(CanonicalizationError);
  });

  it("drops undefined object properties", () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
  });

  it("normalizes parsed JSON text", () => {
    expect(normalizeJsonText('{"b":1,"a":2}')).toBe('{"a":2,"b":1}');
  });

  it("hashes with sha256", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
