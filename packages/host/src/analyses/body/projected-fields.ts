import type { DataflowAccount, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BlockId, BoundProducerId, ItemNodeRef, LocalId, OriginsId, PlaceId, ProjectionPathId, TyId } from "../../ids/contract.js";
import type { AppliedOriginsValue, AppliedSummary, ClassFieldDefault, LogicalCellRow, MirPoint, ProjectedCell, ProjectedCellOccurrence, ProjectedCellSource,
  RelationalArena, Summary, SummaryCompletionValue, SummaryWrite } from "../../ir-facts/contract.js";
import type { MirBody, MirOperand, MirStatement, MirTerminator } from "../../ir-mir/contract.js";
import type { MemberSelection } from "../../ir-tir/contract.js";
import { exposedLocals } from "./held-aliases.js";
import type { HeldProjections, IncomingFamily } from "./projection-effects.js";
import { referenceTransferKind } from "./projection-effects.js";
import type { CreatedCompletion } from "./created-results.js";
import { completionOriginAt } from "./created-results.js";
import { bodyFrontier } from "./places.js";
import { orderedRows } from "./source.js";
import { equalHoldings, joinHoldings, replaceHolding } from "./held-aliases.js";
import { updateInputSlots } from "./formed-fields.js";
import type { FieldSlot, PhysicalSlot, SlotIndex } from "./formed-fields.js";
import type { FormedInputs } from "./created-results.js";
import type { InputKey } from "./formed-fields.js";
import type { BindingVector, Execution } from "../../ir-types/contract.js";

export interface ProjectedStore {
  readonly point: MirPoint;
  readonly source: ProjectedCellSource;
  readonly value: OriginsId;
  readonly relativeWrite?: "replacement" | "includes-entry";
}

export type InitializedFields = ReadonlyMap<ProjectionPathId, ProjectedStore>;
type JoinContents = (first: OriginsId, second: OriginsId) => OriginsId | DataflowStop;
type RetainEntry = (path: ProjectionPathId, written: ProjectedStore) => OriginsId | DataflowStop;
type RetainInput = (input: OriginsId, path: ProjectionPathId, written: ProjectedStore) => OriginsId | DataflowStop;
type ClassFieldBaseline = (path: ProjectionPathId) => ClassFieldDefault | DataflowStop | null;
type ClassFieldJoin = (path: ProjectionPathId) => OriginsId | DataflowStop | null;
type ResolveContents = (value: AppliedOriginsValue) => OriginsId | DataflowStop;
type SeparateHoldings = (first: LocalId, second: LocalId) => boolean | DataflowStop;
interface WeakStore {
  readonly holder: LocalId;
  readonly join: JoinContents;
  readonly separate: SeparateHoldings;
}

interface HeldReference {
  readonly initialized: InitializedFields;
  readonly initialContents: "class" | "empty" | "unknown" | "incoming";
  readonly entry: OriginsId | null;
  readonly exposed?: true;
  readonly openEntry?: OpenEntry;
  readonly retained?: OriginsId;
}

export type CompletedFields = Pick<HeldReference, "initialized" | "initialContents" | "openEntry">;

function completionDefault(held: CompletedFields | null | undefined): ClassFieldDefault | null {
  return held?.initialContents === "class" ? held.openEntry?.value ?? "absent" : null;
}

type PendingSlot = "carried" | `cleanup:${number}`;
type HeldLocation = PlaceId | PendingSlot;

export type ProjectedState = ReadonlyMap<FieldSlot, HeldReference> | null;

type AdmitRelations = (records: number, references: number) => DataflowStop | null;

export function bindCompletionProjections(account: DataflowAccount, execution: Execution,
  actual: ReadonlyMap<BlockId, CreatedCompletion<"return" | "unwind">>, cells: LogicalCellRow[],
  pathOf: (rows: RelationalArena["projections"], path: ProjectionPathId) => ProjectionPathId | DataflowStop,
  admit: AdmitRelations): DataflowStop | null {
  for (const [block, completed] of actual) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    if (!completed.retainsCells) continue;
    const { summary, exit } = completed;
    const offers = summary.completionValues;
    for (let index = 0; index < offers.length; index += 1) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const result = offers[index];
      if (result?.kind !== "cell" || result.exit !== exit) continue;
      const row = result === undefined ? undefined : summary.arena.cells[result.cell];
      if (result === undefined || row?.id !== result.cell || row.role.kind !== "projected") continue;
      const { role } = row;
      if (!completed.presentCreated || role.anchor.kind !== "completion" || role.anchor.exit !== exit
        || result.value !== (exit === "return" ? summary.result : summary.thrown)
        || role.anchor.value !== result.value || role.path !== result.path)
        return bodyFrontier("An exact completion projection requires its actual definite reference on that exit.");
      const path = pathOf(summary.arena.projections, role.path);
      if (typeof path !== "number") return path;
      const reserve = admit(1, 2) ?? chargeResultEntries(account, 5 + (completed.projected === null ? 1 : 0));
      if (reserve !== null) return reserve;
      const id = cells.length;
      const next: LogicalCellRow = { id,
        role: { kind: "projected", anchor: { kind: "held", producer: completed.producer }, path },
        occurrence: { kind: "projected", execution, point: { block, statement: null },
          source: { kind: "application", summary: summary.key, cell: result.cell } } };
      completed.projected ??= new Map();
      completed.projected.set(result.cell, id);
      cells.push(next);
    }
  }
  return null;
}

export function joinCompletionFields(account: DataflowAccount, before: InitializedFields | null | undefined,
  after: InitializedFields | null, joinContents: JoinContents, retainEntry: RetainEntry | null): DataflowResult<InitializedFields | null> {
  if (before === undefined || before === after) return { kind: "complete", value: after };
  if (before === null || after === null) return { kind: "complete", value: null };
  return joinFields(account, before, after, joinContents, retainEntry, retainEntry);
}

export interface CompletionProjections {
  readonly cells: readonly LogicalCellRow[];
  readonly contents: readonly SummaryWrite[];
  readonly unwound?: readonly SummaryWrite[];
  readonly results: readonly SummaryCompletionValue[];
}

export interface IncomingFieldExits {
  returned: InitializedFields | null | undefined;
  unwound: InitializedFields | null | undefined;
}

interface IncomingFieldExit {
  readonly path: ProjectionPathId;
  onReturn: ProjectedStore | null;
  onUnwind: ProjectedStore | null;
}

function incomingExits(account: DataflowAccount, incoming: IncomingFieldExits):
  DataflowResult<readonly IncomingFieldExit[] | null> {
  let selected: Map<ProjectionPathId, IncomingFieldExit> | null = null;
  const visit = (fields: InitializedFields | null | undefined, exit: "onReturn" | "onUnwind"): DataflowStop | null => {
    if (fields == null) return null;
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
  const rows: ReadonlyMap<ProjectionPathId, IncomingFieldExit> = selected;
  const retained = chargeWork(account, rows.size) ?? chargeResultEntries(account, 1 + rows.size);
  return retained ?? orderedRows([...rows.values()], (first, second) => first.path - second.path, account);
}

export function finishCompletionProjections(account: DataflowAccount, execution: Execution, arena: RelationalArena,
  bodyCells: readonly LogicalCellRow[], boundaryCount: number, result: OriginsId, returned: CompletedFields | null | undefined,
  thrown: OriginsId, thrownFields: CompletedFields | null | undefined, applied: boolean,
  incoming: ReadonlyMap<BoundProducerId, IncomingFieldExits> | null, admit: AdmitRelations): DataflowResult<CompletionProjections | null> {
  const returning = returned?.initialized;
  const throwing = thrownFields?.initialized;
  const returnDefault = completionDefault(returned);
  const throwDefault = completionDefault(thrownFields);
  if (!returning?.size && !throwing?.size && returnDefault === null && throwDefault === null && !applied && incoming === null)
    return { kind: "complete", value: null };
  const initial = chargeWork(account, 1);
  if (initial !== null) return initial;
  type Entry = { readonly path: ProjectionPathId; readonly store: ProjectedStore };
  const select = (value: OriginsId, fields: InitializedFields | undefined, baseline: ClassFieldDefault | null): DataflowResult<readonly Entry[] | null> => {
    if (!fields?.size && baseline === null) return { kind: "complete", value: null };
    const origin = arena.origins[value];
    if (origin?.kind !== "complete" || origin.includesAbsence || origin.producers.length === 0) return { kind: "complete", value: null };
    for (let index = 0; index < origin.producers.length; index += 1) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const producer = origin.producers[index];
      const bound = producer === undefined ? undefined : arena.boundProducers[producer];
      if (bound === undefined || completionOriginAt(execution.instance.body, arena.producers[bound.producer]) !== "created-call-result")
        return { kind: "complete", value: null };
    }
    if (!fields?.size) return { kind: "complete", value: [] };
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
  const normal = select(result, returning, returnDefault);
  if (normal.kind !== "complete") return normal;
  const another = (returning?.size || returnDefault !== null) && (throwing?.size || throwDefault !== null) ? chargeWork(account, 1) : null;
  if (another !== null) return another;
  const exceptional = select(thrown, throwing, throwDefault);
  if (exceptional.kind !== "complete") return exceptional;
  if (normal.value === null && exceptional.value === null && !applied && incoming === null)
    return { kind: "complete", value: null };
  const setup = chargeWork(account, boundaryCount) ?? chargeResultEntries(account, boundaryCount + 5);
  if (setup !== null) return setup;
  const cells = bodyCells.slice(0, boundaryCount);
  const contents: SummaryWrite[] = [];
  let unwound: SummaryWrite[] | undefined;
  const results: SummaryCompletionValue[] = [];
  const addCell = (path: ProjectionPathId, store: ProjectedStore, anchor: ProjectedCell["anchor"],
    onReturn: OriginsId | null, onUnwind: OriginsId | null): number => {
    const role: ProjectedCell = { kind: "projected", anchor, path };
    const occurrence: ProjectedCellOccurrence = { kind: "projected", execution, point: store.point, source: store.source };
    const projected = { id: cells.length, role, occurrence };
    cells.push(projected);
    if (onReturn !== null) contents.push({ target: projected.id, value: onReturn });
    if (onUnwind !== null) (unwound ??= []).push({ target: projected.id, value: onUnwind });
    return projected.id;
  };
  const append = (exit: "return" | "unwind", value: OriginsId, entries: readonly Entry[] | null,
    baseline: ClassFieldDefault | null): DataflowStop | null => {
    if (entries === null) return null;
    if (baseline !== null) {
      const retained = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (retained !== null) return retained;
      results.push({ kind: "class-default", exit, value, baseline });
    }
    for (const { path, store } of entries) {
      const admitted = chargeWork(account, 2) ?? admit(1, 2) ?? chargeResultEntries(account, 6);
      if (admitted !== null) return admitted;
      const cell = addCell(path, store, { kind: "completion", exit, value }, exit === "return" ? store.value : null,
        exit === "unwind" ? store.value : null);
      results.push({ kind: "cell", exit, value, cell, path });
    }
    return null;
  };
  const appended = append("return", result, normal.value, returnDefault) ?? append("unwind", thrown, exceptional.value, throwDefault);
  if (appended !== null) return appended;
  if (incoming !== null) for (const [producer, exits] of incoming) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const fields = incomingExits(account, exits);
    if (fields.kind !== "complete") return fields;
    for (const row of fields.value ?? []) {
      const store = row.onReturn ?? row.onUnwind;
      if (store === null) continue;
      const admitted = chargeWork(account, 2) ?? admit(1, 2)
        ?? chargeResultEntries(account, 5 + (row.onReturn === null ? 0 : 1) + (row.onUnwind === null ? 0 : unwound === undefined ? 3 : 1));
      if (admitted !== null) return admitted;
      addCell(row.path, store, { kind: "held", producer }, row.onReturn?.value ?? null, row.onUnwind?.value ?? null);
    }
  }
  return { kind: "complete", value: { cells, contents, results,
    ...(unwound === undefined ? {} : { unwound }) } };
}

type Field = Extract<NonNullable<ReturnType<HeldProjections["places"]["get"]>>, { readonly kind: "field" }>;
type FieldUnavailable = "uninitialized" | "unknown" | "incoming" | "outside";
type FieldRead = "initialized" | "initialized-relative" | FieldUnavailable;
type OpenEntry = { readonly kind: "open-entry"; readonly value: OriginsId };
type FieldContent = ClassFieldDefault | FieldUnavailable | OpenEntry;
type VisitSubjects = (value: OriginsId, visit: (subject: BoundProducerId) => DataflowStop | null) => DataflowStop | null;
type ExposeRoots = (place: (place: PlaceId) => DataflowStop | null, value: (value: OriginsId) => DataflowStop | null) => DataflowStop | null;
export interface RetentionEdge {
  readonly root: OriginsId;
  readonly value: OriginsId;
  readonly unknownRoot: boolean;
}

export interface ProjectedFields {
  readonly exposed: ReadonlySet<LocalId> | null;
  readonly expose: (state: ProjectedState, locals: readonly OriginsId[], subjects: VisitSubjects, roots: ExposeRoots) => DataflowResult<ProjectedState>;
  readonly retain: (state: ProjectedState, locals: readonly OriginsId[], subjects: VisitSubjects,
    edges: readonly RetentionEdge[], joinContents: JoinContents) => DataflowResult<ProjectedState>;
  readonly invalidate: (state: ProjectedState, open: (includesAbsence: boolean) => OriginsId | DataflowStop, joinContents: JoinContents,
    widen: (path: ProjectionPathId, previous: OriginsId) => OriginsId | DataflowStop) => DataflowResult<ProjectedState>;
  readonly join: (account: DataflowAccount, before: ProjectedState, after: ProjectedState,
    joinContents: JoinContents) => DataflowResult<ProjectedState>;
  readonly equal: typeof equal;
  readonly initialize: (state: ProjectedState, call: Extract<MirTerminator, { readonly kind: "call" }>, block: BlockId,
    summary: Summary, resolve: () => OriginsId | DataflowStop) => DataflowResult<ProjectedState>;
  readonly apply: (state: ProjectedState, place: HeldLocation, binding: CreatedCompletion<"return" | "unwind">,
    application: AppliedSummary, arena: RelationalArena, exit: "return" | "unwind", resolve: ResolveContents) => DataflowResult<ProjectedState>;
  readonly applyHeld: (state: ProjectedState, place: PlaceId | null, input: "callable-receiver" | null, path: ProjectionPathId, value: OriginsId, arena: RelationalArena,
    point: MirPoint, source: ProjectedCellSource, join: JoinContents, separate: SeparateHoldings,
    keepsEntry: () => boolean | DataflowStop) => DataflowResult<ProjectedState>;
  readonly rebind: (state: ProjectedState, place: HeldLocation, contents: "class" | "empty" | "unknown" | null) => DataflowResult<ProjectedState>;
  readonly transfer: (state: ProjectedState, source: HeldLocation | null, target: HeldLocation | null,
    consume: boolean) => DataflowResult<ProjectedState>;
  readonly form: (state: ProjectedState, destination: PlaceId, inputs: FormedInputs | null) => DataflowResult<ProjectedState>;
  readonly readInput: (state: ProjectedState, handle: PlaceId, input: InputKey, identify: () => ProjectionPathId | DataflowStop) =>
    DataflowResult<{ readonly status: FieldRead; readonly entry: OriginsId | null }>;
  readonly incoming: (receiver: LocalId | null, fieldFormals: ReadonlyMap<number, IncomingFamily> | null,
    entries: readonly { readonly local: LocalId; readonly role: { readonly kind: "receiver" } | { readonly kind: "parameter"; readonly index: number } }[],
    origins: readonly OriginsId[], fieldCaptures: ReadonlySet<number> | null,
    captures: readonly { readonly mode: "captured-value" | "captured-location"; readonly local: LocalId }[],
    finiteWrites: boolean) => DataflowResult<ProjectedState>;
  readonly eachIncoming: (entry: ProjectedState, state: ProjectedState,
    visit: (origin: OriginsId, fields: InitializedFields, initial: InitializedFields) => DataflowStop | null) => DataflowStop | null;
  readonly writableHolding: (state: ProjectedState, field: Field) => DataflowResult<boolean>;
  readonly statement: (state: ProjectedState, statement: MirStatement, block: BlockId, position: number,
    readValue: (operand: MirOperand) => OriginsId | DataflowStop, joinContents: JoinContents,
    separate: SeparateHoldings, locals: readonly OriginsId[], subjects: VisitSubjects | null) => DataflowResult<ProjectedState>;
  readonly read: (state: ProjectedState, field: Field) => DataflowResult<FieldRead>;
  readonly content: (state: ProjectedState, field: Field) => DataflowResult<FieldContent>;
  readonly contentAt: (state: ProjectedState, receiver: PlaceId, input: "callable-receiver" | null, identify: () => ProjectionPathId | DataflowStop) => DataflowResult<FieldContent>;
  readonly readPathAt: (state: ProjectedState, receiver: PlaceId, identify: () => ProjectionPathId | DataflowStop) => DataflowResult<FieldRead>;
  readonly readAt: (state: ProjectedState, receiver: PlaceId, member: MemberSelection) => DataflowResult<FieldRead>;
  readonly completed: (state: ProjectedState, place: HeldLocation) => DataflowResult<CompletedFields | null>;
  readonly mergeCompleted: (before: CompletedFields | null | undefined, after: CompletedFields | null,
    joinContents: JoinContents) => DataflowResult<CompletedFields | null>;
}

function complete(value: ProjectedState): DataflowResult<ProjectedState> {
  return { kind: "complete", value };
}

function external(held: HeldReference): boolean {
  return held.exposed === true || (held.initialContents !== "empty" && held.initialContents !== "class");
}

function holdingAliases(account: DataflowAccount, state: NonNullable<ProjectedState>, locals: readonly OriginsId[],
  subjects: VisitSubjects, scalar: OriginsId): DataflowResult<Map<BoundProducerId, Set<HeldReference>>> {
  const keep = chargeResultEntries(account, 1);
  if (keep !== null) return keep;
  const index = new Map<BoundProducerId, Set<HeldReference>>();
  for (const [slot, held] of state) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const origin = typeof slot === "number" ? locals[slot] : held.entry;
    if (origin == null || origin === scalar) continue;
    const stopped = subjects(origin, identity => {
      let candidates = index.get(identity);
      if (candidates?.has(held)) return null;
      const retained = chargeResultEntries(account, candidates === undefined ? 3 : 1);
      if (retained !== null) return retained;
      if (candidates === undefined) {
        candidates = new Set();
        index.set(identity, candidates);
      }
      candidates.add(held);
      return null;
    });
    if (stopped !== null) return stopped;
  }
  return { kind: "complete", value: index };
}

function changeHoldings(account: DataflowAccount, state: ProjectedState,
  change: (held: HeldReference) => DataflowResult<HeldReference>): DataflowResult<ProjectedState> {
  if (state === null) return complete(state);
  let image: Map<HeldReference, HeldReference> | null = null;
  let result: Map<FieldSlot, HeldReference> | null = null;
  for (const [slot, held] of state) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    let ready = image?.get(held);
    if (ready === undefined) {
      const changed = change(held);
      if (changed.kind !== "complete") return changed;
      ready = changed.value;
      if (ready !== held) {
        const keep = chargeResultEntries(account, image === null ? 2 : 1);
        if (keep !== null) return keep;
        (image ??= new Map()).set(held, ready);
      }
    }
    if (ready === held) continue;
    if (result === null) {
      const copy = chargeWork(account, state.size) ?? chargeResultEntries(account, state.size + 1);
      if (copy !== null) return copy;
      result = new Map(state);
    }
    result.set(slot, ready);
  }
  return complete(result ?? state);
}


function store(account: DataflowAccount, state: ReadonlyMap<FieldSlot, HeldReference>,
  held: HeldReference, path: ProjectionPathId, witness: ProjectedStore, weak: WeakStore | null): DataflowResult<ProjectedState> {
  const size = held.initialized.size;
  const stopped = chargeWork(account, state.size + size) ?? chargeResultEntries(account, state.size + size + 4);
  if (stopped !== null) return stopped;
  const initialized = new Map(held.initialized);
  initialized.set(path, witness);
  const updated = { ...held, initialized };
  const next = new Map<FieldSlot, HeldReference>();
  let widened: Map<HeldReference, HeldReference> | null = null;
  for (const [slot, reference] of state) {
    if (reference === held) {
      next.set(slot, updated);
      continue;
    }
    if (weak === null || reference.initialContents === "incoming" && held.entry === null
      || held.initialContents === "incoming" && reference.entry === null) {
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
    const changed = { ...reference, initialized: fields };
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
  missingLeft: RetainEntry | null, missingRight: RetainEntry | null,
  classLeft: ClassFieldJoin | null = null, classRight: ClassFieldJoin | null = null):
  DataflowResult<InitializedFields> {
  const setup = chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  const initialized = new Map<ProjectionPathId, ProjectedStore>();
  const unchanged = (path: ProjectionPathId, stored: ProjectedStore, retainEntry: RetainEntry | null,
    classBaseline: ClassFieldJoin | null): DataflowStop | null => {
    if (classBaseline !== null) {
      const initial = classBaseline(path);
      if (initial === null) return null;
      if (typeof initial !== "number") return initial;
      const value = joinContents(stored.value, initial);
      if (typeof value !== "number") return value;
      const kept = chargeResultEntries(account, value === stored.value ? 1 : 2);
      if (kept !== null) return kept;
      initialized.set(path, value === stored.value ? stored : { ...stored, value });
      return null;
    }
    if (retainEntry === null || stored.relativeWrite === undefined) return null;
    const kept = chargeResultEntries(account, stored.relativeWrite === "includes-entry" ? 1 : 2);
    if (kept !== null) return kept;
    if (stored.relativeWrite === "includes-entry") initialized.set(path, stored);
    else {
      const value = retainEntry(path, stored);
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
      const stop = unchanged(field, witness, missingRight, classRight);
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
  if (missingLeft !== null || classLeft !== null) for (const [path, stored] of right) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    if (left.has(path)) continue;
    const stop = unchanged(path, stored, missingLeft, classLeft);
    if (stop !== null) return stop;
  }
  return { kind: "complete", value: initialized };
}

function join(account: DataflowAccount, first: ProjectedState, second: ProjectedState, joinContents: JoinContents,
  retainInput: RetainInput, initial: (held: HeldReference, path: ProjectionPathId) => ReturnType<ClassFieldJoin>,
  captures: boolean): DataflowResult<ProjectedState> {
  return joinHoldings(account, first, second, (left, right) => {
    const before = left.entry;
    const after = right.entry;
    const incoming = left.initialContents === "incoming" && right.initialContents === "incoming";
    const retain = (held: HeldReference, entry: OriginsId, path: ProjectionPathId, written: ProjectedStore) => {
      const prior = retainInput(entry, path, written);
      return typeof prior !== "number" || held.openEntry === undefined ? prior : joinContents(prior, held.openEntry.value);
    };
    const initialized = joinFields(account, left.initialized, right.initialized, joinContents,
      incoming && before !== null ? (path, value) => retain(left, before, path, value) : null,
      incoming && after !== null ? (path, value) => retain(right, after, path, value) : null,
      left.initialContents === "class" ? path => initial(left, path) : null,
      right.initialContents === "class" ? path => initial(right, path) : null);
    if (initialized.kind !== "complete") return initialized;
    const entry = before === null || after === null || before === after ? before ?? after : joinContents(before, after);
    if (entry !== null && typeof entry !== "number") return entry;
    let openEntry = left.openEntry ?? right.openEntry;
    if (openEntry !== undefined && left.openEntry !== undefined && right.openEntry !== undefined && left.openEntry.value !== right.openEntry.value) {
      const value = joinContents(left.openEntry.value, right.openEntry.value);
      if (typeof value !== "number") return value;
      const keep = chargeResultEntries(account, 1);
      if (keep !== null) return keep;
      openEntry = { kind: "open-entry", value };
    }
    const retained = left.retained === undefined || right.retained === undefined || left.retained === right.retained
      ? left.retained ?? right.retained : joinContents(left.retained, right.retained);
    if (retained !== undefined && typeof retained !== "number") return retained;
    return { kind: "complete", value: { initialized: initialized.value, initialContents: left.initialContents === right.initialContents ? left.initialContents : "unknown",
      entry, ...(left.exposed || right.exposed ? { exposed: true } : {}), ...(openEntry === undefined ? {} : { openEntry }),
      ...(retained === undefined ? {} : { retained }) } };
  }, captures ? (slot, value) => typeof slot === "object" ? { kind: "complete", value } : null : null);
}

function equal(account: DataflowAccount, first: ProjectedState, second: ProjectedState): boolean {
  return equalHoldings(account, first, second, (left, right) => {
    if (left.initialContents !== right.initialContents || left.entry !== right.entry || left.initialized.size !== right.initialized.size
      || left.exposed !== right.exposed || left.openEntry?.value !== right.openEntry?.value || left.retained !== right.retained)
      return false;
    for (const [field, witness] of left.initialized) {
      if (chargeWork(account, 1) !== null) return true;
      const other = right.initialized.get(field);
      if (other === undefined || witness.value !== other.value || witness.relativeWrite !== other.relativeWrite
        || compareStores(witness, other) !== 0) return false;
    }
    return true;
  });
}

export function projectedFields(body: MirBody, account: DataflowAccount, projections: HeldProjections | null, scalar: OriginsId,
  fieldOf: (field: ItemNodeRef, bindings: BindingVector, storage: TyId) => DataflowResult<MemberSelection | null>,
  pathOf: (member: MemberSelection) => ProjectionPathId | DataflowStop, retainEntry: RetainInput,
  referenceStorage: (storage: TyId) => boolean | DataflowStop, classFieldBaseline: ClassFieldBaseline,
  absentFieldValue: () => OriginsId | DataflowStop): DataflowResult<ProjectedFields> {
  const escaped = exposedLocals(body, account);
  if (escaped.kind !== "complete") return escaped;
  const exposed = escaped.value;
  const local = (place: PlaceId): LocalId | undefined => {
    const base = body.places[place]?.base;
    return base?.kind === "local" ? base.local : undefined;
  };
  const location = (place: HeldLocation | null): PhysicalSlot | undefined => place === null ? undefined
    : typeof place === "string" ? place : projections?.refined?.get(place) ?? local(place);
  const expose: ProjectedFields["expose"] = (state, locals, subjects, roots) => {
    if (state === null) return complete(state);
    const setup = chargeResultEntries(account, 1);
    if (setup !== null) return setup;
    let aliases: Map<BoundProducerId, Set<HeldReference>> | null = null;
    let reachable: Set<HeldReference> | null = null;
    const queue: HeldReference[] = [];
    const mark = (held: HeldReference): DataflowStop | null => {
      if (reachable?.has(held)) return null;
      const keep = chargeResultEntries(account, reachable === null ? 3 : 2);
      if (keep !== null) return keep;
      (reachable ??= new Set()).add(held);
      queue.push(held);
      return null;
    };
    const markValue = (value: OriginsId): DataflowStop | null => subjects(value, subject => {
      if (aliases === null) {
        const indexed = holdingAliases(account, state, locals, subjects, scalar);
        if (indexed.kind !== "complete") return indexed;
        aliases = indexed.value;
      }
      const candidates = aliases.get(subject);
      if (candidates === undefined) return null;
      for (const held of candidates) {
        const stopped = chargeWork(account, 1) ?? mark(held);
        if (stopped !== null) return stopped;
      }
      return null;
    });
    const supplied = roots(place => {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const slot = location(place);
      const held = slot === undefined ? undefined : state.get(slot);
      if (held !== undefined) return mark(held);
      const origin = typeof slot === "number" ? locals[slot] : undefined;
      return origin === undefined || origin === scalar ? null : markValue(origin);
    }, markValue);
    if (supplied !== null) return supplied;
    for (const held of state.values()) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (!external(held) || held.initialized.size === 0 && held.retained === undefined) continue;
      const stop = mark(held);
      if (stop !== null) return stop;
    }
    if (reachable === null) return complete(state);
    for (const held of queue) {
      if (held.retained !== undefined) {
        const stop = chargeWork(account, 1) ?? markValue(held.retained);
        if (stop !== null) return stop;
      }
      for (const written of held.initialized.values()) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        if (written.value === scalar) continue;
        const stop = markValue(written.value);
        if (stop !== null) return stop;
      }
    }
    return changeHoldings(account, state, held => {
      if (external(held) || !reachable?.has(held)) return { kind: "complete", value: held };
      const keep = chargeResultEntries(account, 1);
      return keep ?? { kind: "complete", value: { ...held, exposed: true } };
    });
  };
  const setup = chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  const unavailable = (held: HeldReference | undefined): FieldUnavailable => held === undefined ? "outside"
    : held.initialContents === "empty" || held.initialContents === "class" ? "uninitialized"
      : held.initialContents === "incoming" ? "incoming" : "unknown";
  const initial = (held: CompletedFields, path: ProjectionPathId): ReturnType<ClassFieldBaseline> => {
    if (held.initialContents !== "class") return null;
    const value = classFieldBaseline(path);
    return value === "absent" ? held.openEntry?.value ?? value : value;
  };
  const joinInitial = (held: CompletedFields, path: ProjectionPathId): ReturnType<ClassFieldJoin> => {
    const baseline = initial(held, path);
    return baseline === "absent" ? absentFieldValue() : baseline;
  };
  const contentOf = (known: ProjectedStore | undefined, held: HeldReference | undefined, baseline: ClassFieldDefault | null): FieldContent =>
    known?.value ?? baseline ?? (held?.initialContents === "incoming" ? held.openEntry ?? "incoming" : unavailable(held));
  const readStatus = (known: ProjectedStore | undefined, held: HeldReference | undefined, baseline: ClassFieldDefault | null): FieldRead =>
    known === undefined ? baseline === null ? unavailable(held) : "initialized" : known.relativeWrite === "includes-entry" ? "incoming"
      : held !== undefined && held.entry !== null ? "initialized-relative" : "initialized";
  const writable = (held: HeldReference | undefined): boolean =>
    held !== undefined && (held.entry === null || held.initialContents === "incoming");
  const relativeValue = (arena: RelationalArena, path: ProjectionPathId, value: OriginsId, entry: OriginsId | null):
    ProjectedStore["relativeWrite"] | DataflowStop => {
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    const selected = arena.projections[path];
    if (selected?.id !== path || selected.parent !== null || selected.projection.kind !== "field")
      return bodyFrontier("An applied store retains its actual direct field.");
    const storage = selected.projection.member.decision.write ?? selected.projection.member.decision.read;
    if (storage === null) return bodyFrontier("An applied store retains its actual field storage.");
    const isReference = referenceStorage(storage);
    if (typeof isReference !== "boolean") return isReference;
    if (!isReference) return undefined;
    const origins = arena.origins[value];
    if (origins?.id !== value) return bodyFrontier("An applied store retains its actual caller Origins.");
    const root = entry === null ? undefined : arena.origins[entry]?.producers[0];
    const original = root === undefined ? undefined : arena.producers[arena.boundProducers[root]?.producer ?? -1];
    for (let index = 0; index < origins.producers.length; index += 1) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const identity = origins.producers[index];
      const bound = identity === undefined ? undefined : arena.boundProducers[identity];
      const producer = bound === undefined ? undefined : arena.producers[bound.producer];
      if (producer?.path === path && original?.kind === producer.kind
        && (producer.kind === "receiver" || (producer.kind === "parameter" || producer.kind === "capture")
          && "index" in original && original.index === producer.index)) return "includes-entry";
    }
    return "replacement";
  };
  type SelectField<Value> = (known: ProjectedStore | undefined, held: HeldReference | undefined, baseline: ClassFieldDefault | null) => Value;
  const readSlot = <Value>(state: ProjectedState, holder: FieldSlot | undefined, identify: () => ProjectionPathId | DataflowStop,
    select: SelectField<Value>): DataflowResult<Value> => {
    const held = holder === undefined ? undefined : state?.get(holder);
    if (held === undefined) return { kind: "complete", value: select(undefined, undefined, null) };
    const path = identify();
    if (typeof path !== "number") return path;
    const known = held.initialized.get(path);
    const baseline = known === undefined ? initial(held, path) : null;
    return baseline !== null && typeof baseline === "object" ? baseline : { kind: "complete", value: select(known, held, baseline) };
  };
  const tracks = (field: Field): boolean => field.value === "scalar" || field.value === "reference" || field.value === "reference-optional";
  const ownField = <Value>(state: ProjectedState, field: Field,
    select: SelectField<Value>): DataflowResult<Value> => {
    if (state === null || !tracks(field) && field.value !== "write-only") return { kind: "complete", value: select(undefined, undefined, null) };
    const work = chargeWork(account, 1);
    return work ?? readSlot(state, field.holder, () => pathOf(field.member), select);
  };
  const receiverField = <Value>(state: ProjectedState, receiver: PlaceId, identify: () => ProjectionPathId | DataflowStop,
    select: SelectField<Value>, input: InputKey | null): DataflowResult<Value> => {
    const prior = accountFailure(account);
    if (prior !== null) return prior;
    if (state === null) return { kind: "complete", value: select(undefined, undefined, null) };
    const work = chargeWork(account, input === null ? 1 : 2);
    if (work !== null) return work;
    const slot = location(receiver);
    const held = input === null || slot === undefined ? slot : inputSlots?.get(slot)?.get(input);
    if (input !== null && (held === undefined || !state.has(held)))
      return bodyFrontier("A saved input needs its captured reference on the actual held value.");
    return readSlot(state, held, identify, select);
  };
  let inputSlots: SlotIndex | null = null;
  const movedInputs = (state: ProjectedState, result: DataflowResult<ProjectedState>, from: PhysicalSlot | undefined,
    to: PhysicalSlot | undefined, consume: boolean): DataflowResult<ProjectedState> => {
    if (result.kind !== "complete" || inputSlots === null || from === to) return result;
    const check = chargeWork(account, 1);
    return check ?? updateInputSlots(account, inputSlots, state, result.value, from, to, consume, null);
  };
  const hold = (state: ProjectedState, slot: PhysicalSlot, contents: HeldReference["initialContents"] | null): DataflowResult<ProjectedState> => {
    if (typeof slot === "number" && exposed?.has(slot) === true) return complete(state);
    if (contents === null) return replaceHolding(account, state, slot, undefined);
    const group = chargeResultEntries(account, 2);
    return group ?? replaceHolding(account, state, slot, { initialized: new Map(), initialContents: contents, entry: null });
  };
  const storeApplied = (state: NonNullable<ProjectedState>, held: HeldReference, path: ProjectionPathId, value: OriginsId,
    arena: RelationalArena, point: MirPoint, source: ProjectedCellSource, weak: WeakStore | null): DataflowResult<ProjectedState> => {
    const relative = held.initialContents === "incoming" ? relativeValue(arena, path, value, held.entry) : undefined;
    if (relative !== undefined && typeof relative !== "string") return relative;
    const previous = held.initialized.get(path);
    if (weak === null && previous?.value === value && previous.relativeWrite === relative) return complete(state);
    const kept = chargeResultEntries(account, 1);
    if (kept !== null) return kept;
    const written: ProjectedStore = relative === undefined ? { point, source, value } : { point, source, value, relativeWrite: relative };
    return store(account, state, held, path, written, weak);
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
    exposed, expose,
    join: (account, before, after, joinContents) => join(account, before, after, joinContents, retainEntry, joinInitial, inputSlots !== null), equal, initialize,
    retain(state, locals, subjects, edges, joinContents) {
      if (state === null || edges.length === 0) return complete(state);
      const indexed = holdingAliases(account, state, locals, subjects, scalar);
      if (indexed.kind !== "complete") return indexed;
      const setup = chargeResultEntries(account, 2);
      if (setup !== null) return setup;
      const retained = new Map<HeldReference, OriginsId>();
      const exposedValues = new Set<OriginsId>();
      for (const edge of edges) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        let outside = edge.unknownRoot;
        const accepted = subjects(edge.root, subject => {
          const candidates = indexed.value.get(subject);
          if (candidates === undefined) {
            outside = true;
            return null;
          }
          for (const held of candidates) {
            const step = chargeWork(account, 1);
            if (step !== null) return step;
            const before = retained.get(held) ?? held.retained;
            const value = before === undefined ? edge.value : joinContents(before, edge.value);
            if (typeof value !== "number") return value;
            if (value === before) continue;
            const keep = chargeResultEntries(account, retained.has(held) ? 0 : 1);
            if (keep !== null) return keep;
            retained.set(held, value);
          }
          return null;
        });
        if (accepted !== null) return accepted;
        if (outside && !exposedValues.has(edge.value)) {
          const keep = chargeResultEntries(account, 1);
          if (keep !== null) return keep;
          exposedValues.add(edge.value);
        }
      }
      const updated = retained.size === 0 ? complete(state) : changeHoldings(account, state, held => {
        const value = retained.get(held);
        if (value === undefined) return { kind: "complete", value: held };
        const keep = chargeResultEntries(account, 1);
        return keep ?? { kind: "complete", value: { ...held, retained: value } };
      });
      if (updated.kind !== "complete") return updated;
      return expose(updated.value, locals, subjects, (_place, publish) => {
        for (const value of exposedValues) {
          const stopped = chargeWork(account, 1) ?? publish(value);
          if (stopped !== null) return stopped;
        }
        return null;
      });
    },
    invalidate(state, openContents, joinContents, widen) {
      return changeHoldings(account, state, held => {
        if (!external(held)) return { kind: "complete", value: held };
        let initialized: Map<ProjectionPathId, ProjectedStore> | null = null;
        for (const [path, written] of held.initialized) {
          const read = chargeWork(account, 1);
          if (read !== null) return read;
          if (written.value === scalar) continue;
          const value = widen(path, written.value);
          if (typeof value !== "number") return value;
          if (value === written.value) continue;
          if (initialized === null) {
            const copy = chargeWork(account, held.initialized.size) ?? chargeResultEntries(account, held.initialized.size + 1);
            if (copy !== null) return copy;
            initialized = new Map(held.initialized);
          }
          const keep = chargeResultEntries(account, 1);
          if (keep !== null) return keep;
          initialized.set(path, { ...written, value });
        }
        const ambient = held.initialContents === "incoming" || held.initialContents === "class"
          ? openContents(held.initialContents === "class") : undefined;
        if (ambient !== undefined && typeof ambient !== "number") return ambient;
        const open = ambient === undefined || held.openEntry === undefined ? ambient : joinContents(held.openEntry.value, ambient);
        if (open !== undefined && typeof open !== "number") return open;
        if (initialized === null && open === held.openEntry?.value) return { kind: "complete", value: held };
        const keep = chargeResultEntries(account, open === held.openEntry?.value ? 1 : 2);
        if (keep !== null) return keep;
        return { kind: "complete", value: { ...held, initialized: initialized ?? held.initialized,
          ...(open === undefined || open === held.openEntry?.value ? {} : { openEntry: { kind: "open-entry", value: open } }) } };
      });
    },
    apply(state, place, binding, application, arena, exit, resolve) {
      if (state === null || binding.projected === null && application.completionValues.length === 0) return complete(state);
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const slot = location(place);
      const initial = slot === undefined ? undefined : state.get(slot);
      if (slot === undefined || initial === undefined) return complete(state);
      let current = state;
      for (const offered of application.completionValues) {
        const opened = chargeWork(account, 1);
        if (opened !== null) return opened;
        if (offered.kind !== "class-default" || offered.source.exit !== exit) continue;
        if (!binding.presentCreated || binding.summary !== application.source || binding.exit !== exit)
          return bodyFrontier("A class field baseline requires its actual created completion and exit.");
        const baseline = offered.baseline === "absent" ? null : resolve(offered.baseline);
        if (baseline !== null && typeof baseline !== "number") return baseline;
        const keep = chargeResultEntries(account, baseline === null ? 1 : 2);
        if (keep !== null) return keep;
        const ready: HeldReference = { ...initial, initialContents: "class",
          ...(baseline === null ? {} : { exposed: true, openEntry: { kind: "open-entry", value: baseline } }) };
        const replaced = replaceHolding(account, state, slot, ready);
        if (replaced.kind !== "complete" || replaced.value === null) return replaced;
        current = replaced.value;
        break;
      }
      const projected = binding.projected;
      if (projected === null) return complete(current);
      const writes = exit === "return" ? application.contentsOnReturn : application.contentsOnUnwind;
      for (let index = 0; index < writes.length; index += 1) {
        const step = chargeWork(account, 2);
        if (step !== null) return step;
        const write = writes[index];
        const target = write?.target.kind === "located" ? write.target.same : null;
        const row = target == null ? undefined : arena.cells[target.cell];
        if (write === undefined || row?.role.kind !== "projected") continue;
        const { occurrence, role } = row;
        if (role.anchor.kind !== "held" || occurrence.kind !== "projected" || occurrence.source.kind !== "application"
          || projected.get(occurrence.source.cell) !== row.id) continue;
        if (role.anchor.producer !== binding.producer || occurrence.point.block !== application.at.point.block)
          return bodyFrontier("An applied field projection needs the exact completed caller binding.");
        const offers = write.value;
        const value = !offers.includesAbsence && offers.boundaries.length === 0 && offers.caller.length === 0 && offers.callee.length === 0
          ? scalar : resolve(offers);
        if (typeof value !== "number") return value;
        const held = current.get(slot);
        if (held === undefined) return bodyFrontier("An applied field retains its currently held reference.");
        const { point, source } = occurrence;
        const stored = storeApplied(current, held, role.path, value, arena, point, source, null);
        if (stored.kind !== "complete" || stored.value === null) return stored;
        current = stored.value;
      }
      return complete(current);
    },
    applyHeld(state, place, input, path, value, arena, point, source, join, separate, keepsEntry) {
      if (state === null || place === null) return complete(state);
      const read = chargeWork(account, input === null ? 1 : 2);
      if (read !== null) return read;
      const slot = location(place);
      const target = slot === undefined || input === null ? slot : inputSlots?.get(slot)?.get(input);
      const held = target === undefined ? undefined : state.get(target);
      if (held === undefined && input !== null) return bodyFrontier("A bound call writes through its saved receiver holding.");
      if (held === undefined) return complete(state);
      if ((held.initialContents === "empty" || held.initialContents === "class") && !held.initialized.has(path)) {
        const entry = keepsEntry();
        if (typeof entry !== "boolean") return entry;
        if (entry) {
          const baseline = initial(held, path);
          if (baseline === null) return complete(state);
          if (typeof baseline === "object") return baseline;
        }
      }
      const weak = typeof slot === "number" && state.size > 1 ? { holder: slot, join, separate } : null;
      const retained = weak === null ? null : chargeResultEntries(account, 1);
      return retained ?? storeApplied(state, held, path, value, arena, point, source, weak);
    },
    rebind(state, place, contents) {
      if (state === null && contents === null) return complete(state);
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const slot = location(place);
      return slot === undefined ? complete(state) : movedInputs(state, hold(state, slot, contents), undefined, slot, false);
    },
    form(state, destination, inputs) {
      if (inputs === null && inputSlots === null && state === null) return complete(state);
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const target = location(destination);
      if (target === undefined || typeof target === "number" && exposed?.has(target)) return complete(state);
      const cleared = replaceHolding(account, state, target, undefined);
      if (inputs === null || cleared.kind !== "complete") return movedInputs(state, cleared, undefined, target, false);
      const keep = chargeResultEntries(account, inputSlots === null ? 2 : 1);
      if (keep !== null) return keep;
      return updateInputSlots(account, inputSlots ??= new Map(), state, cleared.value, undefined, target, false, { inputs, sampled(place) {
        const paid = chargeWork(account, 1);
        if (paid !== null) return paid;
        const slot = location(place);
        const value = slot === undefined ? undefined : state?.get(slot);
        if (value !== undefined) return { kind: "complete", value };
        const unknown = chargeResultEntries(account, 2);
        return unknown ?? { kind: "complete", value: { initialized: new Map(), initialContents: "unknown", entry: null } };
      } });
    },
    readInput(state, handle, input, identify) {
      const paid = chargeWork(account, 2);
      if (paid !== null) return paid;
      const holder = location(handle);
      const slot = holder === undefined ? undefined : inputSlots?.get(holder)?.get(input);
      if (slot === undefined || !state?.has(slot)) return bodyFrontier("A saved input needs its captured reference on the actual held value.");
      const retained = chargeResultEntries(account, 1);
      return retained ?? readSlot(state, slot, identify, (store, held, baseline) => ({ status: readStatus(store, held, baseline), entry: held?.entry ?? null }));
    },
    transfer(state, source, destination, consume) {
      if (state === null) return complete(state);
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const from = location(source);
      const to = location(destination);
      if (from === to) return complete(state);
      const held = from === undefined ? undefined : state.get(from);
      const remove = consume && from !== undefined && held !== undefined ? from : undefined;
      if (to === undefined) return movedInputs(state, remove === undefined ? complete(state) : replaceHolding(account, state, remove, undefined),
        from, undefined, consume);
      const incoming = typeof to === "number" && exposed?.has(to) === true ? undefined : held;
      const target = typeof to === "number" && exposed?.has(to) === true ? undefined : to;
      if (remove === undefined) return movedInputs(state, replaceHolding(account, state, to, incoming), from, target, consume);
      if (incoming === undefined && !state.has(to)) return movedInputs(state, replaceHolding(account, state, remove, undefined), from, target, consume);
      const kept = chargeWork(account, state.size) ?? chargeResultEntries(account, state.size + 1);
      if (kept !== null) return kept;
      const next = new Map(state);
      next.delete(remove);
      if (incoming === undefined) next.delete(to);
      else next.set(to, incoming);
      return movedInputs(state, complete(next.size === 0 ? null : next), from, target, consume);
    },
    incoming(receiver, fieldFormals, entries, origins, fieldCaptures, captures, finiteWrites) {
      let rows: Map<FieldSlot, HeldReference> | null = null;
      const include = (local: LocalId): DataflowStop | null => {
        const read = chargeWork(account, 1);
        if (read !== null || exposed?.has(local) === true) return read;
        const entry = origins[local];
        if (entry === undefined) return bodyFrontier("An incoming object retains its own entry Origins.");
        const growth = chargeResultEntries(account, (rows === null ? 4 : 3) + (finiteWrites ? 1 : 0));
        if (growth !== null) return growth;
        const held: HeldReference = { initialContents: "incoming", initialized: new Map(), entry };
        (rows ??= new Map()).set(local, held);
        if (finiteWrites) rows.set(`entry:${local}`, held);
        return null;
      };
      const initial = receiver === null ? null : include(receiver);
      if (initial !== null) return initial;
      if (fieldFormals !== null) for (let index = 0; index < entries.length; index += 1) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const row = entries[index];
        if (row?.role.kind !== "parameter") continue;
        const family = fieldFormals.get(row.role.index);
        if (family === undefined || family === "array") continue;
        const stop = include(row.local);
        if (stop !== null) return stop;
      }
      if (fieldCaptures !== null) for (const index of fieldCaptures) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const capture = captures[index];
        if (capture?.mode !== "captured-value") continue;
        const stop = include(capture.local);
        if (stop !== null) return stop;
      }
      return complete(rows);
    },
    eachIncoming(entry, state, visit) {
      if (entry === null) return null;
      for (const [slot, original] of entry) {
        const work = chargeWork(account, 1);
        if (work !== null) return work;
        if (typeof slot !== "string" || !slot.startsWith("entry:") || original.entry === null) continue;
        const current = state?.get(slot);
        if (current === undefined || current.entry !== original.entry)
          return bodyFrontier("A projected exit retains the object of its actual incoming argument.");
        const stopped = visit(original.entry, current.initialized, original.initialized);
        if (stopped !== null) return stopped;
      }
      return null;
    },
    writableHolding(state, field) {
      const prior = accountFailure(account);
      if (prior !== null) return prior;
      if (state === null) return { kind: "complete", value: false };
      const read = chargeWork(account, 1);
      return read ?? { kind: "complete", value: writable(state.get(field.holder)) };
    },
    statement(state, statement, block, position, readValue, joinContents, separate, locals, subjects) {
      if (state === null) return complete(state);
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (statement.kind === "storage-live" || statement.kind === "storage-dead")
        return movedInputs(state, replaceHolding(account, state, statement.local, undefined), undefined, statement.local, false);
      if (statement.kind !== "assign") return complete(state);
      const field = projections?.places.get(statement.place);
      if (field?.kind === "field" && (tracks(field) || field.value === "write-only")) {
        const held = state.get(field.holder);
        if (held === undefined || field.value === "write-only" && !writable(held)) {
          if (subjects === null || field.value === "scalar" || statement.value.kind !== "use") return complete(state);
          const value = readValue(statement.value.operand);
          return typeof value !== "number" ? value : value === scalar ? complete(state)
            : expose(state, locals, subjects, (_place, publish) => publish(value));
        }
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
        const updated = store(account, state, held, path, written, weak ? { holder: field.holder, join: joinContents, separate } : null);
        return updated.kind !== "complete" || subjects === null || value === scalar || !external(held) ? updated
          : expose(updated.value, locals, subjects, (_place, publish) => publish(value));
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
        const transfer = referenceTransferKind(value, target.storage);
        if (transfer === "optional-injection") {
          const optionals = projections?.optionalValues;
          if (optionals != null) {
            const select = chargeWork(account, 1);
            if (select !== null) return select;
            const optional = optionals.get(slot);
            if (optional?.statement === statement) operand = optional.operand;
          }
        } else if (transfer !== null && transfer !== "callable") operand = value.operand;
      }
      const source = operand?.kind === "place" ? location(operand.place) : undefined;
      return movedInputs(state, replaceHolding(account, state, slot, source === undefined ? undefined : state.get(source)), source, slot, false);
    },
    completed(state, place) {
      if (state === null) return { kind: "complete", value: null };
      const admission = chargeWork(account, 1);
      if (admission !== null) return admission;
      const slot = location(place);
      return { kind: "complete", value: slot === undefined ? null : state.get(slot) ?? null };
    },
    mergeCompleted(before, after, joinContents) {
      if (before === undefined || before === after) return { kind: "complete", value: after };
      if (before === null || after === null) return { kind: "complete", value: null };
      const initialContents = before.initialContents === after.initialContents ? before.initialContents : "unknown";
      const first = initialContents === "class" ? before.openEntry : undefined;
      const second = initialContents === "class" ? after.openEntry : undefined;
      const fields: DataflowResult<InitializedFields> = before.initialized === after.initialized ? { kind: "complete", value: before.initialized }
        : joinFields(account, before.initialized, after.initialized, joinContents, null, null,
          before.initialContents === "class" ? path => joinInitial(before, path) : null,
          after.initialContents === "class" ? path => joinInitial(after, path) : null);
      if (fields.kind !== "complete") return fields;
      const open = first !== undefined && second !== undefined && first.value !== second.value ? joinContents(first.value, second.value)
        : (first ?? second)?.value;
      if (open !== undefined && typeof open !== "number") return open;
      if (fields.value === before.initialized && initialContents === before.initialContents && open === before.openEntry?.value)
        return { kind: "complete", value: before };
      if (fields.value === after.initialized && initialContents === after.initialContents && open === after.openEntry?.value)
        return { kind: "complete", value: after };
      const keep = chargeResultEntries(account, open === undefined ? 1 : 2);
      return keep ?? { kind: "complete", value: { initialized: fields.value, initialContents,
        ...(open === undefined ? {} : { openEntry: { kind: "open-entry", value: open } }) } };
    },
    content: (state, field) => ownField(state, field, contentOf),
    contentAt: (state, receiver, input, identify) => receiverField(state, receiver, identify, contentOf, input),
    readPathAt: (state, receiver, identify) => receiverField(state, receiver, identify, readStatus, null),
    read: (state, field) => ownField(state, field, readStatus),
    readAt: (state, receiver, member) => receiverField(state, receiver, () => pathOf(member), readStatus, null),
  } };
}
