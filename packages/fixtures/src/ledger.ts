import type { Effect } from "@effectspec/domain";

export interface StoredEffect extends Effect {
  payloadDigest: string;
  visibleAtTick: number;
}

interface PendingCommit {
  effect: StoredEffect;
  atTick: number;
}

interface NamespaceState {
  effects: StoredEffect[];
  pending: PendingCommit[];
  currentTick: number;
  nextEffectSeq: number;
}

export class Ledger {
  private readonly namespaces = new Map<string, NamespaceState>();

  reset(namespace: string): void {
    this.namespaces.set(namespace, {
      effects: [],
      pending: [],
      currentTick: 0,
      nextEffectSeq: 1,
    });
  }

  private state(namespace: string): NamespaceState {
    const existing = this.namespaces.get(namespace);
    if (existing) return existing;
    const created: NamespaceState = {
      effects: [],
      pending: [],
      currentTick: 0,
      nextEffectSeq: 1,
    };
    this.namespaces.set(namespace, created);
    return created;
  }

  currentTick(namespace: string): number {
    return this.state(namespace).currentTick;
  }

  advance(namespace: string, ticks: number): void {
    if (!Number.isInteger(ticks) || ticks < 0) throw new Error("ticks must be a non-negative integer");
    const state = this.state(namespace);
    state.currentTick += ticks;
    const due = state.pending.filter((entry) => entry.atTick <= state.currentTick);
    state.pending = state.pending.filter((entry) => entry.atTick > state.currentTick);
    for (const entry of due) this.effects(state).push(entry.effect);
  }

  private effects(state: NamespaceState): StoredEffect[] {
    return state.effects;
  }

  appendEffect(namespace: string, effect: Effect, payloadDigest: string, readLagTicks: number): StoredEffect {
    const state = this.state(namespace);
    const stored: StoredEffect = {
      ...effect,
      payloadDigest,
      visibleAtTick: effect.logicalTick + readLagTicks,
    };
    state.effects.push(stored);
    state.nextEffectSeq += 1;
    return stored;
  }

  scheduleEffect(
    namespace: string,
    effect: Effect,
    payloadDigest: string,
    readLagTicks: number,
    atTick: number,
  ): StoredEffect {
    const state = this.state(namespace);
    const stored: StoredEffect = {
      ...effect,
      payloadDigest,
      visibleAtTick: atTick + readLagTicks,
    };
    state.pending.push({ effect: stored, atTick });
    return stored;
  }

  effectsFor(namespace: string): StoredEffect[] {
    return [...this.state(namespace).effects];
  }

  pendingCount(namespace: string): number {
    return this.state(namespace).pending.length;
  }

  findVisibleByIntent(namespace: string, intentId: string): StoredEffect | undefined {
    const state = this.state(namespace);
    return [...state.effects]
      .reverse()
      .find((effect) => effect.correlationId === intentId && effect.visibleAtTick <= state.currentTick);
  }

  findAnyByKey(namespace: string, keyHash: string): StoredEffect | undefined {
    const state = this.state(namespace);
    return state.effects.find((effect) => effect.keyHash === keyHash);
  }

  nextEffectId(namespace: string): string {
    const state = this.state(namespace);
    return `eff_${String(state.nextEffectSeq).padStart(6, "0")}`;
  }
}
