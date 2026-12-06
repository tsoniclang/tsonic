import type { DataflowAccount, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import type { LocalId, PlaceId } from "../../ids/contract.js";
import type { MirBody } from "../../ir-mir/contract.js";
import { visitMirStorageExposures } from "../../ir-mir/index.js";
import { chargeResultEntries, chargeWork } from "../../dataflow/index.js";

export type HeldAliases<Slot, Value extends object> = ReadonlyMap<Slot, Value> | null;

function complete<Value>(value: Value): DataflowResult<Value> { return { kind: "complete", value }; }

export function exposedLocals(body: MirBody, account: DataflowAccount): DataflowResult<ReadonlySet<LocalId> | null> {
  let exposed: Set<LocalId> | null = null;
  const expose = (place: PlaceId): DataflowStop | null => {
    let base = body.places[place]?.base;
    while (base?.kind === "checked" && base.projection.kind === "refined" && base.place < place) {
      const step = chargeWork(account, 1);
      if (step !== null) return step;
      place = base.place;
      base = body.places[place]?.base;
    }
    const slot = base?.kind === "local" ? base.local : undefined;
    if (slot === undefined || exposed?.has(slot) === true) return null;
    const kept = chargeResultEntries(account, exposed === null ? 2 : 1);
    if (kept !== null) return kept;
    exposed ??= new Set();
    exposed.add(slot);
    return null;
  };
  const cut = visitMirStorageExposures(body, { admit: () => chargeWork(account, 1),
    address: expose, capture: value => value.capture === "captured-value" ? null : expose(value.place) });
  return cut ?? { kind: "complete", value: exposed };
}

export function replaceHolding<Slot, Value extends object>(account: DataflowAccount, state: HeldAliases<Slot, Value>,
  slot: Slot, held: Value | undefined): DataflowResult<HeldAliases<Slot, Value>> {
  if (state?.get(slot) === held) return complete(state);
  if (held === undefined && state?.size === 1) return complete(null);
  const size = state?.size ?? 0;
  const stopped = chargeWork(account, size) ?? chargeResultEntries(account, size + (held === undefined ? 1 : 2));
  if (stopped !== null) return stopped;
  const next = new Map(state);
  if (held === undefined) next.delete(slot);
  else next.set(slot, held);
  return complete(next);
}

export function joinHoldings<Slot, Value extends object>(account: DataflowAccount, first: HeldAliases<Slot, Value>, second: HeldAliases<Slot, Value>,
  combine: (first: Value, second: Value) => DataflowResult<Value>,
  unmatched: ((slot: Slot, held: Value, absent: "first" | "second") => DataflowResult<Value> | null) | null): DataflowResult<HeldAliases<Slot, Value>> {
  if (first === second) return complete(first);
  if (unmatched === null && (first === null || second === null)) return complete(null);
  const setup = chargeResultEntries(account, 2);
  if (setup !== null) return setup;
  const rows = new Map<Slot, Value>();
  const partitions = new Map<Value, Map<Value, Value>>();
  const singleton = (slot: Slot, value: Value, absent: "first" | "second"): DataflowStop | null => {
    if (unmatched === null) return null;
    const keep = chargeResultEntries(account, 2);
    if (keep !== null) return keep;
    const group = unmatched(slot, value, absent);
    if (group === null) return null;
    if (group.kind !== "complete") return group;
    rows.set(slot, group.value);
    return null;
  };
  let paired = 0;
  if (first !== null) for (const [slot, left] of first) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const right = second?.get(slot);
    if (right === undefined) {
      if (unmatched !== null) {
        const stop = singleton(slot, left, "second");
        if (stop !== null) return stop;
      }
      continue;
    }
    paired += 1;
    const row = chargeResultEntries(account, 1);
    if (row !== null) return row;
    if (left === right) {
      rows.set(slot, left);
      continue;
    }
    let matches = partitions.get(left);
    let group = matches?.get(right);
    if (group === undefined) {
      const retained = chargeResultEntries(account, matches === undefined ? 4 : 2);
      if (retained !== null) return retained;
      const combined = combine(left, right);
      if (combined.kind !== "complete") return combined;
      group = combined.value;
      if (matches === undefined) {
        matches = new Map();
        partitions.set(left, matches);
      }
      matches.set(right, group);
    }
    rows.set(slot, group);
  }
  if (unmatched !== null && second !== null && paired < second.size) for (const [slot, value] of second) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    if (rows.has(slot)) continue;
    const stop = singleton(slot, value, "first");
    if (stop !== null) return stop;
  }
  return complete(rows.size === 0 ? null : rows);
}

export function equalHoldings<Slot, Value extends object>(account: DataflowAccount, first: HeldAliases<Slot, Value>,
  second: HeldAliases<Slot, Value>, same: (left: Value, right: Value) => boolean): boolean {
  if (first === second) return true;
  if (first === null || second === null || first.size !== second.size) return false;
  if (chargeResultEntries(account, 2) !== null) return true;
  const matches = new Map<Value, Value>();
  const inverse = new Map<Value, Value>();
  for (const [slot, left] of first) {
    if (chargeWork(account, 1) !== null) return true;
    const right = second.get(slot);
    if (right === undefined) return false;
    const known = matches.get(left);
    if (known !== undefined) {
      if (known !== right) return false;
      continue;
    }
    if (inverse.has(right)) return false;
    if (!same(left, right)) return false;
    if (chargeResultEntries(account, 2) !== null) return true;
    matches.set(left, right);
    inverse.set(right, left);
  }
  return true;
}
