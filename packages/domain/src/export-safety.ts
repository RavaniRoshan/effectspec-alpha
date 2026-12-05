import path from "node:path";
import { sha256Hex } from "./canonical.js";

export class ExportSafetyError extends Error {}

const HOST_PATH_PATTERNS: RegExp[] = [
  /(?:\/home|\/Users|\/root)\/[^\s"'\\]+/g,
  /[A-Za-z]:\\{1,2}Users\\{1,2}[^\s"']+/g,
];

export function findHostPaths(text: string): string[] {
  const hits: string[] = [];
  for (const pattern of HOST_PATH_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      hits.push(match[0]);
    }
  }
  return hits;
}

export function assertNoHostPaths(text: string, label = "export"): void {
  const hits = findHostPaths(text);
  if (hits.length > 0) {
    throw new ExportSafetyError(`${label} contains an absolute host path: ${hits[0]}`);
  }
}

export function toPortablePath(root: string, target: string): string {
  return path.relative(root, target).split(path.sep).join("/");
}

export interface ArtifactEntry {
  path: string;
  sha256: string;
  bytes: number;
}

export interface ArtifactCheck {
  ok: boolean;
  errors: string[];
}

export async function verifyArtifactEntries(
  entries: ArtifactEntry[],
  read: (relativePath: string) => Promise<Buffer>,
): Promise<ArtifactCheck> {
  const errors: string[] = [];
  for (const entry of entries) {
    let content: Buffer;
    try {
      content = await read(entry.path);
    } catch {
      errors.push(`missing artifact: ${entry.path}`);
      continue;
    }
    if (content.length !== entry.bytes) {
      errors.push(
        `byte size mismatch: ${entry.path} (expected ${entry.bytes}, got ${content.length})`,
      );
    }
    if (sha256Hex(content) !== entry.sha256) {
      errors.push(`hash mismatch: ${entry.path}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
