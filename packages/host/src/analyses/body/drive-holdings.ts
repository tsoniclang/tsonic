import type { DataflowAccount, DataflowResult } from "../../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BoundProducerId, LocalId, OriginsId, PlaceId } from "../../ids/contract.js";
import type { RelationalArena } from "../../ir-facts/contract.js";
import type { MirBody, MirOperand } from "../../ir-mir/contract.js";
import { localOwnershipOfMir } from "../../ir-mir/index.js";
import { equalHoldings, joinHoldings, replaceHolding } from "./held-aliases.js";
import type { HeldAliases } from "./held-aliases.js";
import { bodyFrontier } from "./places.js";

type Dormant = ReadonlySet<BoundProducerId>;
export type DriveHoldings = HeldAliases<number, Dormant>;

export interface ReturnedInput {
  readonly place: PlaceId | null;
  readonly origins: OriginsId;
}

function ownedSlot(body: MirBody, place: PlaceId, exposed: ReadonlySet<LocalId> | null): LocalId | undefined {
  const base = body.places[place]?.base;
  if (base?.kind !== "local" || exposed?.has(base.local)) return undefined;
  const local = body.locals[base.local];
  return local !== undefined && localOwnershipOfMir(local.mode) === "body" ? base.local : undefined;
}

export function heldAt(body: MirBody, state: DriveHoldings, operand: MirOperand): Dormant | undefined {
  return heldPlace(body, state, operand.kind === "place" ? operand.place : null);
}

function heldPlace(body: MirBody, state: DriveHoldings, place: PlaceId | null): Dormant | undefined {
  if (state === null || place === null) return undefined;
  const base = body.places[place]?.base;
  return base?.kind === "local" ? state.get(base.local) : undefined;
}

export function formHeld(account: DataflowAccount, body: MirBody, exposed: ReadonlySet<LocalId> | null,
  state: DriveHoldings, destination: PlaceId, producer: BoundProducerId): DataflowResult<DriveHoldings> {
  const read = chargeWork(account, 3);
  if (read !== null) return read;
  const slot = ownedSlot(body, destination, exposed);
  if (slot === undefined) return { kind: "complete", value: state };
  const keep = chargeResultEntries(account, 2);
  if (keep !== null) return keep;
  const dormant = new Set<BoundProducerId>();
  dormant.add(producer);
  return replaceHolding(account, state, slot, dormant);
}

export function assignHeld(account: DataflowAccount, body: MirBody, exposed: ReadonlySet<LocalId> | null,
  state: DriveHoldings, destination: PlaceId, operand: MirOperand | null): DataflowResult<DriveHoldings> {
  if (state === null) return { kind: "complete", value: null };
  const read = chargeWork(account, 3);
  if (read !== null) return read;
  const slot = ownedSlot(body, destination, exposed);
  if (slot === undefined) return { kind: "complete", value: state };
  return replaceHolding(account, state, slot, operand === null ? undefined : heldAt(body, state, operand));
}

export function returnHeld(account: DataflowAccount, body: MirBody, exposed: ReadonlySet<LocalId> | null,
  after: DriveHoldings, destination: PlaceId, before: DriveHoldings, source: ReturnedInput | null,
  arena: RelationalArena, created: BoundProducerId | null): DataflowResult<DriveHoldings> {
  const read = chargeWork(account, 3);
  if (read !== null) return read;
  const slot = ownedSlot(body, destination, exposed);
  if (slot === undefined) return { kind: "complete", value: after };
  const known = heldPlace(body, before, source?.place ?? null);
  if (known !== undefined) return replaceHolding(account, after, slot, known);
  const lookup = chargeWork(account, 1);
  if (lookup !== null) return lookup;
  const value = source === null ? null : arena.origins[source.origins];
  if (source !== null && value?.id !== source.origins)
    return bodyFrontier("A returned input retains its own caller Origins before alternatives are joined.");
  const count = value?.producers.length ?? (created === null ? 0 : 1);
  const keep = chargeWork(account, count) ?? chargeResultEntries(account, count + 1);
  if (keep !== null) return keep;
  const possible = new Set(value?.producers);
  if (source === null && created !== null) possible.add(created);
  return replaceHolding(account, after, slot, possible);
}

export function forgetHeld(account: DataflowAccount, state: DriveHoldings, slot: number): DataflowResult<DriveHoldings> {
  if (state === null) return { kind: "complete", value: null };
  const read = chargeWork(account, 1);
  return read ?? replaceHolding(account, state, slot, undefined);
}

export function forgetWrites(account: DataflowAccount, state: DriveHoldings, writes: readonly number[]): DataflowResult<DriveHoldings> {
  for (let index = 0; state !== null && index < writes.length; index++) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const slot = writes[index];
    if (slot === undefined) return bodyFrontier("A primitive write names its actual local slot.");
    const kept = forgetHeld(account, state, slot);
    if (kept.kind !== "complete") return kept;
    state = kept.value;
  }
  return { kind: "complete", value: state };
}

export function driveHeld(account: DataflowAccount, body: MirBody, state: DriveHoldings, operand: MirOperand): DataflowResult<DriveHoldings> {
  if (state === null) return { kind: "complete", value: null };
  const read = chargeWork(account, 2);
  if (read !== null) return read;
  const group = heldAt(body, state, operand);
  if (group === undefined || group.size === 0) return { kind: "complete", value: state };
  const copy = chargeWork(account, state.size) ?? chargeResultEntries(account, state.size + 2);
  if (copy !== null) return copy;
  const next = new Map<number, Dormant>();
  const started = new Set<BoundProducerId>();
  for (const [slot, held] of state) next.set(slot, held === group ? started : held);
  return { kind: "complete", value: next };
}

export function joinDrives(account: DataflowAccount, left: DriveHoldings, right: DriveHoldings,
  originsLeft: readonly OriginsId[], originsRight: readonly OriginsId[], arena: RelationalArena): DataflowResult<DriveHoldings> {
  const combine = (before: Dormant, after: Iterable<BoundProducerId>): DataflowResult<Dormant> => {
    const copy = chargeWork(account, before.size) ?? chargeResultEntries(account, before.size);
    if (copy !== null) return copy;
    const dormant = new Set(before);
    for (const producer of after) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (dormant.has(producer)) continue;
      const keep = chargeResultEntries(account, 1);
      if (keep !== null) return keep;
      dormant.add(producer);
    }
    return { kind: "complete", value: dormant };
  };
  return joinHoldings(account, left, right, combine, (slot, held, absent) => {
    const read = chargeWork(account, 3);
    if (read !== null) return read;
    const id = (absent === "first" ? originsLeft : originsRight)[slot];
    const source = id === undefined ? undefined : arena.origins[id];
    if (source === undefined || source.id !== id) return bodyFrontier("A one-sided handle join requires the other path's actual slot value.");
    return combine(held, source.producers);
  });
}

export function sameDrives(account: DataflowAccount, left: DriveHoldings, right: DriveHoldings): boolean {
  return equalHoldings(account, left, right, (before, after) => {
    if (before === after) return true;
    if (before.size !== after.size) return false;
    for (const producer of before) {
      if (chargeWork(account, 1) !== null) return true;
      if (!after.has(producer)) return false;
    }
    return true;
  });
}
