import type { DataflowAccount, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BlockId, BoundProducerId, ItemNodeRef, LocalId, OriginsId, PlaceId, ProjectionPathId, TyId } from "../../ids/contract.js";
import type { AppliedOriginsValue, AppliedSummary, LogicalCellRow, MirPoint, ProjectedCellProof, ProjectedCellSource, ProjectedExecutionProof,
  RelationalArena, Summary, SummaryCompletionCell, SummaryWrite } from "../../ir-facts/contract.js";
import type { MirBody, MirOperand, MirStatement, MirTerminator } from "../../ir-mir/contract.js";
import type { MemberSelection } from "../../ir-tir/contract.js";
import { visitMirStorageExposures } from "../../ir-mir/index.js";
import type { HeldProjections } from "./projection-effects.js";
import { interfaceReferenceOperand } from "./projection-effects.js";
import type { CreatedCompletion, ProjectedBinding, ProjectedReceiverCall } from "./created-results.js";
import { isCreatedAt } from "./created-results.js";
import { bodyFrontier } from "./places.js";
import { orderedRows } from "./source.js";
import type { BindingVector, Execution } from "../../ir-types/contract.js";

export interface ProjectedStore {
  readonly point: MirPoint;
  readonly source: ProjectedCellSource;
  readonly value: OriginsId;
  readonly relativeWrite?: "replacement" | "includes-entry";
}

export type InitializedFields = ReadonlyMap<ProjectionPathId, ProjectedStore>;
type JoinContents = (first: OriginsId, second: OriginsId) => OriginsId | DataflowStop;
type RetainEntry = (path: ProjectionPathId, value: OriginsId) => OriginsId | DataflowStop;
type ResolveContents = (value: AppliedOriginsValue) => OriginsId | DataflowStop;
type SeparateHoldings = (first: LocalId, second: LocalId) => boolean | DataflowStop;
interface WeakStore {
  readonly holder: LocalId;
  readonly join: JoinContents;
  readonly separate: SeparateHoldings;
}

interface HeldReference {
  readonly initialized: InitializedFields;
  readonly initialContents: "empty" | "unknown" | "incoming";
  readonly relative: boolean;
}

type PendingSlot = "carried" | `cleanup:${number}`;
type HeldSlot = LocalId | PendingSlot;
type HeldLocation = PlaceId | PendingSlot;

export type ProjectedState = ReadonlyMap<HeldSlot, HeldReference> | null;

type AdmitRelations = (records: number, references: number) => DataflowStop | null;

export function bindReceiverProjections(account: DataflowAccount, execution: Execution, block: BlockId, summary: Summary,
  receiver: PlaceId, producer: BoundProducerId, cells: LogicalCellRow[], prior: ProjectedCellProof[] | null,
  pathOf: (rows: RelationalArena["projections"], path: ProjectionPathId) => ProjectionPathId | DataflowStop,
  admit: AdmitRelations): DataflowResult<{ readonly binding: ProjectedReceiverCall | null; readonly proof: ProjectedCellProof[] | null }> {
  let projected: Map<number, number> | null = null;
  let proof = prior;
  for (const cell of summary.arena.cells) {
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    if (cell.role.kind !== "projected" || cell.role.anchor.kind !== "held") continue;
    const root = summary.arena.boundProducers[cell.role.anchor.producer];
    const bound = root === undefined ? undefined : summary.arena.producers[root.producer];
    if (bound?.kind !== "receiver" || bound.path !== null) continue;
    const path = pathOf(summary.arena.projections, cell.role.path);
    if (typeof path !== "number") return path;
    const reserve = admit(1, 2) ?? chargeResultEntries(account, 8 + (proof === null ? 1 : 0) + (projected === null ? 1 : 0));
    if (reserve !== null) return reserve;
    const id = cells.length;
    const row: ProjectedCellProof["row"] = { id, lifetimes: [],
      role: { kind: "projected", anchor: { kind: "held", producer }, path },
      occurrence: { kind: "projected", execution, point: { block, statement: null },
        source: { kind: "application", summary: summary.key, cell: cell.id } } };
    (projected ??= new Map()).set(cell.id, id);
    cells.push(row);
    (proof ??= []).push({ row, onReturn: null, onUnwind: null });
  }
  const growth = chargeResultEntries(account, projected === null ? 1 : 2);
  return growth ?? { kind: "complete", value: { binding: projected === null ? null : { summary, receiver, producer, projected }, proof } };
}

export function bindCompletionProjections(account: DataflowAccount, execution: Execution,
  actual: ReadonlyMap<BlockId, CreatedCompletion<"return" | "unwind">>, cells: LogicalCellRow[], prior: ProjectedCellProof[] | null,
  pathOf: (rows: RelationalArena["projections"], path: ProjectionPathId) => ProjectionPathId | DataflowStop,
  admit: AdmitRelations): DataflowResult<ProjectedCellProof[] | null> {
  let proof = prior;
  for (const [block, completed] of actual) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    if (!completed.retainsCells) continue;
    const { summary, exit } = completed;
    const offers = summary.completionCells;
    for (let index = 0; index < offers.length; index += 1) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const result = offers[index];
      if (result?.exit !== exit) continue;
      const row = result === undefined ? undefined : summary.arena.cells[result.cell];
      if (result === undefined || row?.id !== result.cell || row.role.kind !== "projected") continue;
      const { role } = row;
      if (!completed.presentCreated || role.anchor.kind !== "completion" || role.anchor.exit !== exit
        || result.value !== (exit === "return" ? summary.result : summary.thrown)
        || role.anchor.value !== result.value || role.path !== result.path)
        return bodyFrontier("An exact completion projection requires its actual definite reference on that exit.");
      const path = pathOf(summary.arena.projections, role.path);
      if (typeof path !== "number") return path;
      const reserve = admit(1, 2) ?? chargeResultEntries(account, 8 + (proof === null ? 1 : 0)
        + (completed.projected === null ? 1 : 0));
      if (reserve !== null) return reserve;
      const id = cells.length;
      const next: ProjectedCellProof["row"] = { id, lifetimes: [],
        role: { kind: "projected", anchor: { kind: "held", producer: completed.producer }, path },
        occurrence: { kind: "projected", execution, point: { block, statement: null },
          source: { kind: "application", summary: summary.key, cell: result.cell } } };
      completed.projected ??= new Map();
      completed.projected.set(result.cell, id);
      cells.push(next);
      (proof ??= []).push({ row: next, onReturn: null, onUnwind: null });
    }
  }
  return { kind: "complete", value: proof };
}

export function joinCompletionFields(account: DataflowAccount, before: InitializedFields | null | undefined,
  after: InitializedFields | null, joinContents: JoinContents, retainEntry: RetainEntry | null): DataflowResult<InitializedFields | null> {
  if (before === undefined || before === after) return { kind: "complete", value: after };
  if (before === null || after === null) return { kind: "complete", value: null };
  return joinFields(account, before, after, joinContents, retainEntry);
}

export interface CompletionProjections {
  readonly cells: readonly LogicalCellRow[];
  readonly contents: readonly SummaryWrite[];
  readonly unwound?: readonly SummaryWrite[];
  readonly results: readonly SummaryCompletionCell[];
  readonly proof: ProjectedExecutionProof;
}

export interface ReceiverFieldExits {
  readonly receiver: BoundProducerId;
  readonly returned: InitializedFields | null;
  readonly unwound: InitializedFields | null;
}

interface ReceiverFieldExit {
  readonly path: ProjectionPathId;
  onReturn: ProjectedStore | null;
  onUnwind: ProjectedStore | null;
}

function receiverExits(account: DataflowAccount, incoming: ReceiverFieldExits | null):
  DataflowResult<readonly ReceiverFieldExit[] | null> {
  if (incoming === null) return { kind: "complete", value: null };
  let selected: Map<ProjectionPathId, ReceiverFieldExit> | null = null;
  const visit = (fields: InitializedFields | null, exit: "onReturn" | "onUnwind"): DataflowStop | null => {
    if (fields === null) return null;
    for (const [path, actual] of fields) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      let row = selected?.get(path);
      if (row === undefined) {
        const retained = chargeResultEntries(account, selected === null ? 3 : 2);
        if (retained !== null) return retained;
        row = { path, onReturn: null, onUnwind: null };
        (selected ??= new Map()).set(path, row);
      }
      row[exit] = actual;
    }
    return null;
  };
  const stop = visit(incoming.returned, "onReturn") ?? visit(incoming.unwound, "onUnwind");
  if (stop !== null) return stop;
  if (selected === null) return { kind: "complete", value: null };
  const rows: ReadonlyMap<ProjectionPathId, ReceiverFieldExit> = selected;
  const retained = chargeWork(account, rows.size) ?? chargeResultEntries(account, 1 + rows.size);
  return retained ?? orderedRows([...rows.values()], (first, second) => first.path - second.path, account);
}

export function finishCompletionProjections(account: DataflowAccount, execution: Execution, arena: RelationalArena,
  bodyCells: LogicalCellRow[], boundaryCount: number, result: OriginsId, returned: InitializedFields | null | undefined,
  thrown: OriginsId, thrownFields: InitializedFields | null | undefined, applied: ProjectedCellProof[] | null,
  incoming: ReceiverFieldExits | null, admit: AdmitRelations): DataflowResult<CompletionProjections | null> {
  const receiver = receiverExits(account, incoming);
  if (receiver.kind !== "complete") return receiver;
  if (!returned?.size && !thrownFields?.size && applied === null && receiver.value === null)
    return { kind: "complete", value: null };
  const initial = chargeWork(account, 1);
  if (initial !== null) return initial;
  type Entry = { readonly path: ProjectionPathId; readonly store: ProjectedStore };
  const select = (value: OriginsId, fields: InitializedFields | null | undefined): DataflowResult<readonly Entry[]> => {
    if (!fields?.size) return { kind: "complete", value: [] };
    const origin = arena.origins[value];
    if (origin?.kind !== "complete" || origin.includesAbsence || origin.producers.length === 0) return { kind: "complete", value: [] };
    for (let index = 0; index < origin.producers.length; index += 1) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const producer = origin.producers[index];
      const bound = producer === undefined ? undefined : arena.boundProducers[producer];
      if (bound === undefined || !isCreatedAt(execution.instance.body, arena.producers[bound.producer]))
        return { kind: "complete", value: [] };
    }
    const setup = chargeResultEntries(account, 1);
    if (setup !== null) return setup;
    const selected: Entry[] = [];
    for (const [path, store] of fields) {
      const retained = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (retained !== null) return retained;
      selected.push({ path, store });
    }
    return orderedRows(selected, (first, second) => first.path - second.path, account);
  };
  const normal = select(result, returned);
  if (normal.kind !== "complete") return normal;
  const another = returned?.size && thrownFields?.size ? chargeWork(account, 1) : null;
  if (another !== null) return another;
  const exceptional = select(thrown, thrownFields);
  if (exceptional.kind !== "complete") return exceptional;
  if (normal.value.length === 0 && exceptional.value.length === 0 && applied === null && receiver.value === null)
    return { kind: "complete", value: null };
  const setup = chargeWork(account, boundaryCount) ?? chargeResultEntries(account, boundaryCount + 7 + (applied === null ? 1 : 0));
  if (setup !== null) return setup;
  const cells = bodyCells.slice(0, boundaryCount);
  const contents: SummaryWrite[] = [];
  let unwound: SummaryWrite[] | undefined;
  const results: SummaryCompletionCell[] = [];
  const summary: ProjectedCellProof[] = [];
  const body = applied ?? [];
  const addCell = (path: ProjectionPathId, store: ProjectedStore, anchor: ProjectedCellProof["row"]["role"]["anchor"],
    onReturn: OriginsId | null, onUnwind: OriginsId | null): number => {
    const role: ProjectedCellProof["row"]["role"] = { kind: "projected", anchor, path };
    const occurrence: ProjectedCellProof["row"]["occurrence"] = { kind: "projected", execution, point: store.point, source: store.source };
    const original = { id: bodyCells.length, role, occurrence, lifetimes: [] };
    const projected = { id: cells.length, role, occurrence, lifetimes: original.lifetimes };
    bodyCells.push(original);
    cells.push(projected);
    body.push({ row: original, onReturn, onUnwind });
    summary.push({ row: projected, onReturn, onUnwind });
    if (onReturn !== null) contents.push({ target: projected.id, value: onReturn });
    if (onUnwind !== null) (unwound ??= []).push({ target: projected.id, value: onUnwind });
    return projected.id;
  };
  const append = (exit: "return" | "unwind", value: OriginsId, entries: readonly Entry[]): DataflowStop | null => {
    for (const { path, store } of entries) {
      const admitted = chargeWork(account, 2) ?? admit(1, 2) ?? chargeResultEntries(account, 12);
      if (admitted !== null) return admitted;
      const cell = addCell(path, store, { kind: "completion", exit, value }, exit === "return" ? store.value : null,
        exit === "unwind" ? store.value : null);
      results.push({ exit, value, cell, path });
    }
    return null;
  };
  const appended = append("return", result, normal.value) ?? append("unwind", thrown, exceptional.value);
  if (appended !== null) return appended;
  if (incoming !== null && receiver.value !== null) for (const row of receiver.value) {
    const store = row.onReturn ?? row.onUnwind;
    if (store === null) continue;
    const admitted = chargeWork(account, 2) ?? admit(1, 2)
      ?? chargeResultEntries(account, 11 + (row.onReturn === null ? 0 : 1) + (row.onUnwind === null ? 0 : unwound === undefined ? 3 : 1));
    if (admitted !== null) return admitted;
    addCell(row.path, store, { kind: "held", producer: incoming.receiver }, row.onReturn?.value ?? null, row.onUnwind?.value ?? null);
  }
  return { kind: "complete", value: { cells, contents, results, proof: { body, summary },
    ...(unwound === undefined ? {} : { unwound }) } };
}

type Field = Extract<NonNullable<ReturnType<HeldProjections["places"]["get"]>>, { readonly kind: "field" }>;
type FieldUnavailable = "uninitialized" | "unknown" | "incoming" | "outside";
type FieldRead = "initialized" | "initialized-relative" | FieldUnavailable;
type FieldContent = OriginsId | FieldUnavailable;

export interface ProjectedFields {
  readonly join: (account: DataflowAccount, before: ProjectedState, after: ProjectedState,
    joinContents: JoinContents) => DataflowResult<ProjectedState>;
  readonly equal: typeof equal;
  readonly initialize: (state: ProjectedState, call: Extract<MirTerminator, { readonly kind: "call" }>, block: BlockId,
    summary: Summary, resolve: () => OriginsId | DataflowStop) => DataflowResult<ProjectedState>;
  readonly apply: (state: ProjectedState, place: HeldLocation, binding: ProjectedBinding,
    application: AppliedSummary, arena: RelationalArena, exit: "return" | "unwind", resolve: ResolveContents) => DataflowResult<ProjectedState>;
  readonly rebind: (state: ProjectedState, place: HeldLocation, contents: HeldReference["initialContents"] | null) => DataflowResult<ProjectedState>;
  readonly transfer: (state: ProjectedState, source: HeldLocation | null, target: HeldLocation | null,
    consume: boolean) => DataflowResult<ProjectedState>;
  readonly incoming: (receiver: LocalId) => DataflowResult<ProjectedState>;
  readonly initialized: (state: ProjectedState, holder: LocalId) => DataflowResult<InitializedFields | null>;
  readonly writableHolding: (state: ProjectedState, field: Field) => DataflowResult<boolean>;
  readonly statement: (state: ProjectedState, statement: MirStatement, block: BlockId, position: number,
    readValue: (operand: MirOperand) => OriginsId | DataflowStop, joinContents: JoinContents,
    separate: SeparateHoldings) => DataflowResult<ProjectedState>;
  readonly read: (state: ProjectedState, field: Field) => DataflowResult<FieldRead>;
  readonly content: (state: ProjectedState, field: Field) => DataflowResult<FieldContent>;
  readonly contentAt: (state: ProjectedState, receiver: PlaceId, identify: () => ProjectionPathId | DataflowStop) => DataflowResult<FieldContent>;
  readonly readPathAt: (state: ProjectedState, receiver: PlaceId, identify: () => ProjectionPathId | DataflowStop) => DataflowResult<FieldRead>;
  readonly readAt: (state: ProjectedState, receiver: PlaceId, member: MemberSelection) => DataflowResult<FieldRead>;
  readonly completed: (state: ProjectedState, place: HeldLocation) => DataflowResult<InitializedFields | null>;
}

function complete(value: ProjectedState): DataflowResult<ProjectedState> {
  return { kind: "complete", value };
}

function replace(account: DataflowAccount, state: ProjectedState, slot: HeldSlot, held: HeldReference | undefined): DataflowResult<ProjectedState> {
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

function store(account: DataflowAccount, state: ReadonlyMap<HeldSlot, HeldReference>,
  held: HeldReference, path: ProjectionPathId, witness: ProjectedStore, weak: WeakStore | null): DataflowResult<ProjectedState> {
  const size = held.initialized.size;
  const stopped = chargeWork(account, state.size + size) ?? chargeResultEntries(account, state.size + size + 4);
  if (stopped !== null) return stopped;
  const initialized = new Map(held.initialized);
  initialized.set(path, witness);
  const updated = { initialized, initialContents: held.initialContents, relative: held.relative };
  const next = new Map<HeldSlot, HeldReference>();
  let widened: Map<HeldReference, HeldReference> | null = null;
  for (const [slot, reference] of state) {
    if (reference === held) {
      next.set(slot, updated);
      continue;
    }
    if (weak === null || reference.initialContents === "incoming" && !held.relative
      || held.initialContents === "incoming" && !reference.relative) {
      next.set(slot, reference);
      continue;
    }
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const reused = widened?.get(reference);
    if (reused !== undefined) {
      next.set(slot, reused);
      continue;
    }
    const prior = reference.initialized.get(path);
    if (prior === undefined || prior.value === witness.value) {
      next.set(slot, reference);
      continue;
    }
    const separate = typeof slot === "number" ? weak.separate(weak.holder, slot) : false;
    if (typeof separate !== "boolean") return separate;
    if (separate) {
      next.set(slot, reference);
      continue;
    }
    const value = weak.join(prior.value, witness.value);
    if (typeof value !== "number") return value;
    if (value === prior.value) {
      next.set(slot, reference);
      continue;
    }
    const width = reference.initialized.size;
    const keep = chargeWork(account, width) ?? chargeResultEntries(account, width + 4 + (widened === null ? 1 : 0));
    if (keep !== null) return keep;
    const fields = new Map(reference.initialized);
    fields.set(path, { ...prior, value });
    const changed = { initialized: fields, initialContents: reference.initialContents, relative: reference.relative };
    (widened ??= new Map()).set(reference, changed);
    next.set(slot, changed);
  }
  return complete(next);
}

function compareStores(left: ProjectedStore, right: ProjectedStore): number {
  const selector = (source: ProjectedCellSource) => source.kind === "application" ? source.cell : source.place;
  return left.point.block - right.point.block
    || (left.point.statement ?? -1) - (right.point.statement ?? -1)
    || (left.source.kind === right.source.kind ? selector(left.source) - selector(right.source)
      : left.source.kind < right.source.kind ? -1 : 1);
}

function joinFields(account: DataflowAccount, left: InitializedFields, right: InitializedFields, joinContents: JoinContents,
  retainEntry: RetainEntry | null):
  DataflowResult<InitializedFields> {
  const setup = chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  const initialized = new Map<ProjectionPathId, ProjectedStore>();
  const unchanged = (path: ProjectionPathId, stored: ProjectedStore): DataflowStop | null => {
    if (retainEntry === null || stored.relativeWrite === undefined) return null;
    const kept = chargeResultEntries(account, stored.relativeWrite === "includes-entry" ? 1 : 2);
    if (kept !== null) return kept;
    if (stored.relativeWrite === "includes-entry") initialized.set(path, stored);
    else {
      const value = retainEntry(path, stored.value);
      if (typeof value !== "number") return value;
      initialized.set(path, { ...stored, value, relativeWrite: "includes-entry" });
    }
    return null;
  };
  for (const [field, witness] of left) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const other = right.get(field);
    if (other === undefined) {
      const stop = unchanged(field, witness);
      if (stop !== null) return stop;
      continue;
    }
    const kept = chargeResultEntries(account, 1);
    if (kept !== null) return kept;
    const preferred = compareStores(witness, other) <= 0 ? witness : other;
    const relative = witness.relativeWrite === "includes-entry" || other.relativeWrite === "includes-entry"
      ? "includes-entry" : witness.relativeWrite ?? other.relativeWrite;
    if (witness.value === other.value && preferred.relativeWrite === relative)
      initialized.set(field, preferred);
    else {
      const value = joinContents(witness.value, other.value);
      if (typeof value !== "number") return value;
      const retained = chargeResultEntries(account, 1);
      if (retained !== null) return retained;
      initialized.set(field, relative === undefined ? { point: preferred.point, source: preferred.source, value }
        : { point: preferred.point, source: preferred.source, value, relativeWrite: relative });
    }
  }
  if (retainEntry !== null) for (const [path, stored] of right) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    if (left.has(path)) continue;
    const stop = unchanged(path, stored);
    if (stop !== null) return stop;
  }
  return { kind: "complete", value: initialized };
}

function join(account: DataflowAccount, first: ProjectedState, second: ProjectedState, joinContents: JoinContents,
  retainEntry: RetainEntry): DataflowResult<ProjectedState> {
  if (first === second) return complete(first);
  if (first === null || second === null) return complete(null);
  const setup = chargeResultEntries(account, 2);
  if (setup !== null) return setup;
  const rows = new Map<HeldSlot, HeldReference>();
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
      const retained = chargeResultEntries(account, matches === undefined ? 4 : 2);
      if (retained !== null) return retained;
      const initialized = joinFields(account, left.initialized, right.initialized, joinContents,
        left.initialContents === "incoming" && right.initialContents === "incoming" ? retainEntry : null);
      if (initialized.kind !== "complete") return initialized;
      group = { initialized: initialized.value, initialContents: left.initialContents === right.initialContents ? left.initialContents : "unknown",
        relative: left.relative || right.relative };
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
    if (right === undefined || left.initialContents !== right.initialContents || left.relative !== right.relative
      || left.initialized.size !== right.initialized.size) return false;
    const known = matches.get(left);
    if (known !== undefined) {
      if (known !== right) return false;
      continue;
    }
    if (inverse.has(right)) return false;
    for (const [field, witness] of left.initialized) {
      if (chargeWork(account, 1) !== null) return true;
      const other = right.initialized.get(field);
      if (other === undefined || witness.value !== other.value || witness.relativeWrite !== other.relativeWrite
        || compareStores(witness, other) !== 0) return false;
    }
    if (chargeResultEntries(account, 2) !== null) return true;
    matches.set(left, right);
    inverse.set(right, left);
  }
  return true;
}

export function projectedFields(body: MirBody, account: DataflowAccount, projections: HeldProjections | null, scalar: OriginsId,
  fieldOf: (field: ItemNodeRef, bindings: BindingVector, storage: TyId) => DataflowResult<MemberSelection | null>,
  identify: (member: MemberSelection) => ProjectionPathId | DataflowStop, retainEntry: RetainEntry,
  referenceStorage: (storage: TyId) => boolean | DataflowStop): DataflowResult<ProjectedFields> {
  let exposed: Set<LocalId> | null = null;
  const local = (place: PlaceId): LocalId | undefined => {
    const base = body.places[place]?.base;
    return base?.kind === "local" ? base.local : undefined;
  };
  const location = (place: HeldLocation | null): HeldSlot | undefined => place === null ? undefined
    : typeof place === "string" ? place : projections?.refined?.get(place) ?? local(place);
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
  let paths: Map<MemberSelection, ProjectionPathId> | null = null;
  const pathOf = (member: MemberSelection): ProjectionPathId | DataflowStop => {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const known = paths?.get(member);
    if (known !== undefined) return known;
    const path = identify(member);
    if (typeof path !== "number") return path;
    const retained = chargeResultEntries(account, paths === null ? 2 : 1);
    if (retained !== null) return retained;
    paths ??= new Map();
    paths.set(member, path);
    return path;
  };
  const unavailable = (held: HeldReference | undefined): FieldUnavailable => held === undefined ? "outside"
    : held.initialContents === "empty" ? "uninitialized" : held.initialContents === "incoming" ? "incoming" : "unknown";
  const contentOf = (known: ProjectedStore | undefined, held: HeldReference | undefined): FieldContent => known?.value ?? unavailable(held);
  const readStatus = (known: ProjectedStore | undefined, held: HeldReference | undefined): FieldRead =>
    known === undefined ? unavailable(held) : known.relativeWrite === "includes-entry" ? "incoming"
      : held?.relative === true ? "initialized-relative" : "initialized";
  const writable = (held: HeldReference | undefined): boolean =>
    held !== undefined && (!held.relative || held.initialContents === "incoming");
  const relativeValue = (arena: RelationalArena, path: ProjectionPathId, value: OriginsId):
    ProjectedStore["relativeWrite"] | DataflowStop => {
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    const selected = arena.projections[path];
    if (selected?.id !== path || selected.parent !== null || selected.projection.kind !== "field")
      return bodyFrontier("An applied receiver store retains its actual direct field.");
    const storage = selected.projection.member.decision.write ?? selected.projection.member.decision.read;
    if (storage === null) return bodyFrontier("An applied receiver store retains its actual field storage.");
    const isReference = referenceStorage(storage);
    if (typeof isReference !== "boolean") return isReference;
    if (!isReference) return undefined;
    const origins = arena.origins[value];
    if (origins?.id !== value) return bodyFrontier("An applied receiver store retains its actual caller Origins.");
    for (let index = 0; index < origins.producers.length; index += 1) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const identity = origins.producers[index];
      const bound = identity === undefined ? undefined : arena.boundProducers[identity];
      const producer = bound === undefined ? undefined : arena.producers[bound.producer];
      if (producer?.kind === "receiver" && producer.path === path) return "includes-entry";
    }
    return "replacement";
  };
  const readSlot = <Value>(state: ProjectedState, holder: LocalId | undefined, identify: () => ProjectionPathId | DataflowStop,
    select: (known: ProjectedStore | undefined, held: HeldReference | undefined) => Value): DataflowResult<Value> => {
    const held = holder === undefined ? undefined : state?.get(holder);
    if (held === undefined) return { kind: "complete", value: select(undefined, undefined) };
    const path = identify();
    if (typeof path !== "number") return path;
    return { kind: "complete", value: select(held.initialized.get(path), held) };
  };
  const tracks = (field: Field): boolean => field.value === "scalar" || field.value === "reference" || field.value === "reference-optional";
  const ownField = <Value>(state: ProjectedState, field: Field,
    select: (known: ProjectedStore | undefined, held: HeldReference | undefined) => Value): DataflowResult<Value> => {
    if (state === null || !tracks(field) && field.value !== "write-only") return { kind: "complete", value: select(undefined, undefined) };
    const work = chargeWork(account, 1);
    return work ?? readSlot(state, field.holder, () => pathOf(field.member), select);
  };
  const receiverField = <Value>(state: ProjectedState, receiver: PlaceId, identify: () => ProjectionPathId | DataflowStop,
    select: (known: ProjectedStore | undefined, held: HeldReference | undefined) => Value): DataflowResult<Value> => {
    const prior = accountFailure(account);
    if (prior !== null) return prior;
    if (state === null) return { kind: "complete", value: select(undefined, undefined) };
    const work = chargeWork(account, 1);
    return work ?? readSlot(state, local(receiver), identify, select);
  };
  const hold = (state: ProjectedState, slot: HeldSlot, contents: HeldReference["initialContents"] | null): DataflowResult<ProjectedState> => {
    if (typeof slot === "number" && exposed?.has(slot) === true) return complete(state);
    if (contents === null) return replace(account, state, slot, undefined);
    const group = chargeResultEntries(account, 2);
    return group ?? replace(account, state, slot, { initialized: new Map(), initialContents: contents, relative: contents === "incoming" });
  };
  const initialized = (state: ProjectedState, slot: LocalId): DataflowResult<InitializedFields | null> => {
    if (state === null) return { kind: "complete", value: null };
    const admission = chargeWork(account, 1);
    return admission ?? { kind: "complete", value: state.get(slot)?.initialized ?? null };
  };
  let placements: Map<MirTerminator, ProjectionPathId | null> | null = null;
  const initialize = (state: ProjectedState, call: Extract<MirTerminator, { readonly kind: "call" }>, block: BlockId,
    summary: Summary, resolve: () => OriginsId | DataflowStop): DataflowResult<ProjectedState> => {
    if (state === null || call.destination === null || call.callee.kind !== "construction") return complete(state);
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    const destination = body.places[call.destination];
    if (destination === undefined) return complete(state);
    const base = destination.base;
    if (base.kind !== "place" || base.projection.kind !== "initialization-field" || base.projection.placement === "formal")
      return complete(state);
    const holder = local(base.place);
    const held = holder === undefined ? undefined : state.get(holder);
    if (held === undefined) return complete(state);
    const selected = call.callee.execution.instance.bindings;
    if (selected.kind !== "instantiated" || !summary.returns)
      return bodyFrontier("A retained field initializer requires its actual bound normal completion.");
    let path = placements?.get(call);
    if (path === undefined) {
      const field = fieldOf(base.projection.field, selected.bindings, destination.storage);
      if (field.kind !== "complete") return field;
      if (field.value === null) path = null;
      else {
        const key = pathOf(field.value);
        if (typeof key !== "number") return key;
        path = key;
      }
      const keep = chargeResultEntries(account, placements === null ? 2 : 1);
      if (keep !== null) return keep;
      (placements ??= new Map()).set(call, path);
    }
    if (path === null) return complete(state);
    const value = resolve();
    if (typeof value !== "number") return value;
    if (held.initialized.get(path)?.value === value) return complete(state);
    const retained = chargeResultEntries(account, 3);
    return retained ?? store(account, state, held, path, { point: { block, statement: null },
      source: { kind: "initializer", place: call.destination, summary: summary.key }, value }, null);
  };
  return { kind: "complete", value: {
    join: (account, before, after, joinContents) => join(account, before, after, joinContents, retainEntry), equal, initialize,
    apply(state, place, binding, application, arena, exit, resolve) {
      if (binding.projected === null || state === null) return complete(state);
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const slot = location(place);
      if (slot === undefined || !state.has(slot)) return complete(state);
      let current = state;
      const writes = exit === "return" ? application.contentsOnReturn : application.contentsOnUnwind;
      for (let index = 0; index < writes.length; index += 1) {
        const step = chargeWork(account, 2);
        if (step !== null) return step;
        const write = writes[index];
        const target = write?.target.same;
        const row = target == null ? undefined : arena.cells[target.cell];
        if (write === undefined || row?.role.kind !== "projected") continue;
        const { occurrence, role } = row;
        if (role.anchor.kind !== "held" || occurrence.kind !== "projected" || occurrence.source.kind !== "application"
          || binding.projected.get(occurrence.source.cell) !== row.id) continue;
        if (role.anchor.producer !== binding.producer || occurrence.point.block !== application.at.point.block)
          return bodyFrontier("An applied field projection needs the exact completed caller binding.");
        const offers = write.value;
        const value = !offers.includesAbsence && offers.boundaries.length === 0 && offers.caller.length === 0 && offers.callee.length === 0
          ? scalar : resolve(offers);
        if (typeof value !== "number") return value;
        const held = current.get(slot);
        if (held === undefined) return bodyFrontier("An applied field retains its currently held reference.");
        const relative = held.initialContents === "incoming" ? relativeValue(arena, role.path, value) : undefined;
        if (relative !== undefined && typeof relative !== "string") return relative;
        const previous = held.initialized.get(role.path);
        if (previous?.value === value && previous.relativeWrite === relative) continue;
        const kept = chargeResultEntries(account, 1);
        if (kept !== null) return kept;
        const { point, source } = occurrence;
        const written: ProjectedStore = relative === undefined ? { point, source, value } : { point, source, value, relativeWrite: relative };
        const stored = store(account, current, held, role.path, written, null);
        if (stored.kind !== "complete" || stored.value === null) return stored;
        current = stored.value;
      }
      return complete(current);
    },
    rebind(state, place, contents) {
      if (state === null && contents === null) return complete(state);
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const slot = location(place);
      return slot === undefined ? complete(state) : hold(state, slot, contents);
    },
    transfer(state, source, target, consume) {
      if (state === null) return complete(state);
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const from = location(source);
      const to = location(target);
      if (from === to) return complete(state);
      const held = from === undefined ? undefined : state.get(from);
      const remove = consume && from !== undefined && held !== undefined ? from : undefined;
      if (to === undefined) return remove === undefined ? complete(state) : replace(account, state, remove, undefined);
      const incoming = typeof to === "number" && exposed?.has(to) === true ? undefined : held;
      if (remove === undefined) return replace(account, state, to, incoming);
      if (incoming === undefined && !state.has(to)) return replace(account, state, remove, undefined);
      const kept = chargeWork(account, state.size) ?? chargeResultEntries(account, state.size + 1);
      if (kept !== null) return kept;
      const next = new Map(state);
      next.delete(remove);
      if (incoming === undefined) next.delete(to);
      else next.set(to, incoming);
      return complete(next.size === 0 ? null : next);
    },
    incoming(receiver) {
      const work = chargeWork(account, 1);
      return work ?? hold(null, receiver, "incoming");
    },
    initialized,
    writableHolding(state, field) {
      const prior = accountFailure(account);
      if (prior !== null) return prior;
      if (state === null) return { kind: "complete", value: false };
      const read = chargeWork(account, 1);
      return read ?? { kind: "complete", value: writable(state.get(field.holder)) };
    },
    statement(state, statement, block, position, readValue, joinContents, separate) {
      if (state === null) return complete(state);
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (statement.kind === "storage-live" || statement.kind === "storage-dead")
        return replace(account, state, statement.local, undefined);
      if (statement.kind !== "assign") return complete(state);
      const field = projections?.places.get(statement.place);
      if (field?.kind === "field" && (tracks(field) || field.value === "write-only")) {
        const held = state.get(field.holder);
        if (held === undefined || field.value === "write-only" && !writable(held)) return complete(state);
        const path = pathOf(field.member);
        if (typeof path !== "number") return path;
        if (statement.value.kind !== "use") return bodyFrontier("A projected field store retains its actual value operand.");
        const value = field.value === "scalar" ? scalar : readValue(statement.value.operand);
        if (typeof value !== "number") return value;
        const weak = field.value === "write-only" && state.size > 1;
        const prior = held.initialized.get(path);
        if (!weak && prior?.value === value && prior.relativeWrite !== "includes-entry") return complete(state);
        const witness = chargeResultEntries(account, weak ? 4 : 3);
        if (witness !== null) return witness;
        const point = { block, statement: position };
        const source: ProjectedCellSource = { kind: "write", place: statement.place };
        const written: ProjectedStore = field.value === "write-only" && held.initialContents === "incoming"
          ? { point, source, value, relativeWrite: "replacement" } : { point, source, value };
        return store(account, state, held, path, written, weak ? { holder: field.holder, join: joinContents, separate } : null);
      }
      const slot = local(statement.place);
      if (slot === undefined || exposed?.has(slot) === true) return complete(state);
      const value = statement.value;
      let operand = value.kind === "use" ? value.operand : null;
      if (value.kind === "convert") {
        const admitted = chargeWork(account, 2);
        if (admitted !== null) return admitted;
        const target = body.locals[slot];
        if (target === undefined) return bodyFrontier("A reference conversion needs its actual destination slot.");
        operand = interfaceReferenceOperand(value, target.storage);
      }
      const source = operand?.kind === "place" ? location(operand.place) : undefined;
      return replace(account, state, slot, source === undefined ? undefined : state.get(source));
    },
    completed(state, place) {
      if (state === null) return { kind: "complete", value: null };
      const admission = chargeWork(account, 1);
      if (admission !== null) return admission;
      const slot = location(place);
      return { kind: "complete", value: slot === undefined ? null : state.get(slot)?.initialized ?? null };
    },
    content: (state, field) => ownField(state, field, contentOf),
    contentAt: (state, receiver, identify) => receiverField(state, receiver, identify, contentOf),
    readPathAt: (state, receiver, identify) => receiverField(state, receiver, identify, readStatus),
    read: (state, field) => ownField(state, field, readStatus),
    readAt: (state, receiver, member) => receiverField(state, receiver, () => pathOf(member), readStatus),
  } };
}
