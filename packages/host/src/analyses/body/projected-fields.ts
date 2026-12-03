import type { DataflowAccount, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { DefId, LocalId, PlaceId, ProjectionPathId } from "../../ids/contract.js";
import { admitBindingIdentity } from "../../ir-facts/index.js";
import type { MirBody, MirStatement, MirTerminator } from "../../ir-mir/contract.js";
import { visitMirStorageExposures } from "../../ir-mir/index.js";
import { bindingVectorKey } from "../../ir-types/index.js";
import type { HeldProjections } from "./projection-effects.js";

interface HeldReference {
  readonly initialized: ReadonlySet<ProjectionPathId>;
}

export type ProjectedState = ReadonlyMap<LocalId, HeldReference> | null;

type Field = Extract<NonNullable<ReturnType<HeldProjections["places"]["get"]>>, { readonly kind: "field" }>;

export interface ProjectedFields {
  readonly join: typeof join;
  readonly equal: typeof equal;
  readonly initialize: (state: ProjectedState, call: Extract<MirTerminator, { readonly kind: "call" }>) => DataflowResult<ProjectedState>;
  readonly fresh: (state: ProjectedState, place: PlaceId) => DataflowResult<ProjectedState>;
  readonly forget: (state: ProjectedState, place: PlaceId) => DataflowResult<ProjectedState>;
  readonly statement: (state: ProjectedState, statement: MirStatement) => DataflowResult<ProjectedState>;
  readonly read: (state: ProjectedState, field: Field) => DataflowResult<"initialized" | "uninitialized" | "outside">;
}

function complete(value: ProjectedState): DataflowResult<ProjectedState> {
  return { kind: "complete", value };
}

function replace(account: DataflowAccount, state: ProjectedState, slot: LocalId, held: HeldReference | undefined): DataflowResult<ProjectedState> {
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

function store(account: DataflowAccount, state: ReadonlyMap<LocalId, HeldReference>,
  held: HeldReference, path: ProjectionPathId): DataflowResult<ProjectedState> {
  if (held.initialized.has(path)) return complete(state);
  const size = held.initialized.size;
  const stopped = chargeWork(account, state.size + size) ?? chargeResultEntries(account, state.size + size + 4);
  if (stopped !== null) return stopped;
  const initialized = new Set(held.initialized);
  initialized.add(path);
  const updated = { initialized };
  const next = new Map<LocalId, HeldReference>();
  for (const [slot, reference] of state) next.set(slot, reference === held ? updated : reference);
  return complete(next);
}

function join(account: DataflowAccount, first: ProjectedState, second: ProjectedState): DataflowResult<ProjectedState> {
  if (first === second) return complete(first);
  if (first === null || second === null) return complete(null);
  const setup = chargeResultEntries(account, 2);
  if (setup !== null) return setup;
  const rows = new Map<LocalId, HeldReference>();
  const partitions = new Map<HeldReference, Map<HeldReference, HeldReference>>();
  for (const [slot, left] of first) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const right = second.get(slot);
    if (right === undefined) continue;
    let matches = partitions.get(left);
    let group = matches?.get(right);
    const row = chargeResultEntries(account, 1);
    if (row !== null) return row;
    if (group === undefined) {
      const retained = chargeResultEntries(account, matches === undefined ? 5 : 3);
      if (retained !== null) return retained;
      const initialized = new Set<ProjectionPathId>();
      for (const field of left.initialized) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        if (!right.initialized.has(field)) continue;
        const kept = chargeResultEntries(account, 1);
        if (kept !== null) return kept;
        initialized.add(field);
      }
      group = { initialized };
      if (matches === undefined) {
        matches = new Map();
        partitions.set(left, matches);
      }
      matches.set(right, group);
    }
    rows.set(slot, group);
  }
  return complete(rows.size === 0 ? null : rows);
}

function equal(account: DataflowAccount, first: ProjectedState, second: ProjectedState): boolean {
  if (first === second) return true;
  if (first === null || second === null || first.size !== second.size) return false;
  if (chargeResultEntries(account, 2) !== null) return true;
  const matches = new Map<HeldReference, HeldReference>();
  const inverse = new Map<HeldReference, HeldReference>();
  for (const [slot, left] of first) {
    if (chargeWork(account, 1) !== null) return true;
    const right = second.get(slot);
    if (right === undefined || left.initialized.size !== right.initialized.size) return false;
    const known = matches.get(left);
    if (known !== undefined) {
      if (known !== right) return false;
      continue;
    }
    if (inverse.has(right)) return false;
    for (const field of left.initialized) {
      if (chargeWork(account, 1) !== null) return true;
      if (!right.initialized.has(field)) return false;
    }
    if (chargeResultEntries(account, 2) !== null) return true;
    matches.set(left, right);
    inverse.set(right, left);
  }
  return true;
}

export function projectedFields(body: MirBody, account: DataflowAccount, projections: HeldProjections,
  identify: (field: Field) => ProjectionPathId | DataflowStop): DataflowResult<ProjectedFields> {
  let exposed: Set<LocalId> | null = null;
  const local = (place: PlaceId): LocalId | undefined => {
    const base = body.places[place]?.base;
    return base?.kind === "local" ? base.local : undefined;
  };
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
  if (cut !== null) return cut;
  const setup = chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  let paths: Map<Field, ProjectionPathId> | null = null;
  const pathOf = (field: Field): ProjectionPathId | DataflowStop => {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const known = paths?.get(field);
    if (known !== undefined) return known;
    const path = identify(field);
    if (typeof path !== "number") return path;
    const retained = chargeResultEntries(account, paths === null ? 2 : 1);
    if (retained !== null) return retained;
    paths ??= new Map();
    paths.set(field, path);
    return path;
  };
  let declaredFields: Map<DefId, Field[]> | null = null;
  const initialize = (state: ProjectedState, call: Extract<MirTerminator, { readonly kind: "call" }>): DataflowResult<ProjectedState> => {
    if (state === null || call.destination === null || call.callee.kind !== "construction") return complete(state);
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    const destination = body.places[call.destination];
    if (destination === undefined) return complete(state);
    const { base } = destination;
    if (base.kind !== "place" || base.projection.kind !== "initialization-field") return complete(state);
    const holder = local(base.place);
    const held = holder === undefined ? undefined : state.get(holder);
    const selected = call.callee.execution.instance.bindings;
    if (held === undefined || selected.kind !== "instantiated") return complete(state);
    if (declaredFields === null) {
      const allocation = chargeResultEntries(account, 1);
      if (allocation !== null) return allocation;
      const fields = new Map<DefId, Field[]>();
      for (const field of projections.places.values()) {
        const visit = chargeWork(account, 1);
        if (visit !== null) return visit;
        if (field.kind !== "field" || field.value !== "scalar") continue;
        const { primary: declaration, selectedDeclarations } = field.member.decision;
        if (declaration === null || selectedDeclarations.length !== 1 || selectedDeclarations[0] !== declaration) continue;
        const qualified = chargeWork(account, declaration.length);
        if (qualified !== null) return qualified;
        const existing = fields.get(declaration);
        const retained = chargeResultEntries(account, existing === undefined ? 3 : 1);
        if (retained !== null) return retained;
        if (existing === undefined) fields.set(declaration, [field]);
        else existing.push(field);
      }
      declaredFields = fields;
    }
    const definition = base.projection.field.owner;
    const paid = chargeWork(account, definition.length);
    if (paid !== null) return paid;
    const choices = declaredFields.get(definition);
    if (choices === undefined) return complete(state);
    const bindings = admitBindingIdentity(selected.bindings, account);
    if (bindings !== null) return bindings;
    const key = bindingVectorKey(selected.bindings);
    let current = state;
    for (let index = 0; index < choices.length; index += 1) {
      const step = chargeWork(account, 1);
      if (step !== null) return step;
      const choice = choices[index];
      if (choice === undefined || destination.storage !== (choice.member.decision.read ?? choice.member.decision.write)) continue;
      const qualifier = admitBindingIdentity(choice.member.decision.bindings, account);
      if (qualifier !== null) return qualifier;
      if (bindingVectorKey(choice.member.decision.bindings) !== key) continue;
      const path = pathOf(choice);
      if (typeof path !== "number") return path;
      const reference = holder === undefined ? undefined : current.get(holder);
      if (reference === undefined) return complete(current);
      const written = store(account, current, reference, path);
      if (written.kind !== "complete" || written.value === null) return written;
      current = written.value;
    }
    return complete(current);
  };
  return { kind: "complete", value: {
    join, equal, initialize,
    fresh(state: ProjectedState, place: PlaceId): DataflowResult<ProjectedState> {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const slot = local(place);
      if (slot === undefined || exposed?.has(slot) === true) return complete(state);
      const group = chargeResultEntries(account, 2);
      return group ?? replace(account, state, slot, { initialized: new Set() });
    },
    forget(state: ProjectedState, place: PlaceId): DataflowResult<ProjectedState> {
      if (state === null) return complete(state);
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const slot = local(place);
      return slot === undefined ? complete(state) : replace(account, state, slot, undefined);
    },
    statement(state: ProjectedState, statement: MirStatement): DataflowResult<ProjectedState> {
      if (state === null) return complete(state);
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (statement.kind === "storage-live" || statement.kind === "storage-dead")
        return replace(account, state, statement.local, undefined);
      if (statement.kind !== "assign") return complete(state);
      const field = projections.places.get(statement.place);
      if (field?.kind === "field" && field.value === "scalar") {
        const held = state.get(field.holder);
        if (held === undefined) return complete(state);
        const path = pathOf(field);
        return typeof path === "number" ? store(account, state, held, path) : path;
      }
      const slot = local(statement.place);
      if (slot === undefined || exposed?.has(slot) === true) return complete(state);
      const source = statement.value.kind === "use" && statement.value.operand.kind === "place" ? local(statement.value.operand.place) : undefined;
      return replace(account, state, slot, source === undefined ? undefined : state.get(source));
    },
    read(state: ProjectedState, field: Field): DataflowResult<"initialized" | "uninitialized" | "outside"> {
      if (state === null || field.value !== "scalar") return { kind: "complete", value: "outside" };
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const held = state.get(field.holder);
      if (held === undefined) return { kind: "complete", value: "outside" };
      const path = pathOf(field);
      if (typeof path !== "number") return path;
      return { kind: "complete", value: held.initialized.has(path) ? "initialized" : "uninitialized" };
    },
  } };
}
