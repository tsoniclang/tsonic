import type { DataflowAccount, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BlockId, BoundProducerId, DefId, LocalId, OriginsId, PlaceId, ProjectionPathId } from "../../ids/contract.js";
import type { AppliedSummary, LogicalCellRow, MirPoint, ProjectedCellProof, ProjectedCellSource, ProjectedExecutionProof,
  RelationalArena, Summary, SummaryResultCell, SummaryWrite } from "../../ir-facts/contract.js";
import { admitBindingIdentity } from "../../ir-facts/index.js";
import type { MirBody, MirStatement, MirTerminator } from "../../ir-mir/contract.js";
import type { MemberSelection } from "../../ir-tir/contract.js";
import { visitMirStorageExposures } from "../../ir-mir/index.js";
import { bindingVectorKey } from "../../ir-types/index.js";
import type { HeldProjections } from "./projection-effects.js";
import type { CreatedReturn, ProjectedBinding, ProjectedReceiverCall } from "./created-results.js";
import { isCreatedAt } from "./created-results.js";
import { bodyFrontier } from "./places.js";
import { orderedRows } from "./source.js";
import type { Execution } from "../../ir-types/contract.js";

export interface ProjectedStore {
  readonly point: MirPoint;
  readonly source: ProjectedCellSource;
}

export type InitializedFields = ReadonlyMap<ProjectionPathId, ProjectedStore | null>;

interface HeldReference {
  readonly initialized: InitializedFields;
  readonly initialContents: "empty" | "unknown" | "incoming";
}

export type ProjectedState = ReadonlyMap<LocalId, HeldReference> | null;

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

export function bindReturnedProjections(account: DataflowAccount, execution: Execution,
  actual: ReadonlyMap<BlockId, CreatedReturn>, cells: LogicalCellRow[],
  pathOf: (rows: RelationalArena["projections"], path: ProjectionPathId) => ProjectionPathId | DataflowStop,
  admit: AdmitRelations): DataflowResult<ProjectedCellProof[] | null> {
  let proof: ProjectedCellProof[] | null = null;
  for (const [block, returned] of actual) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const { summary } = returned;
    const offers = summary.resultCells;
    for (let index = 0; index < offers.length; index += 1) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const result = offers[index];
      const row = result === undefined ? undefined : summary.arena.cells[result.cell];
      if (result === undefined || row?.id !== result.cell || row.role.kind !== "projected") continue;
      const { role } = row;
      if (!returned.presentCreated || role.anchor.kind !== "result" || result.value !== summary.result
        || role.anchor.value !== result.value || role.path !== result.path)
        return bodyFrontier("An exact result projection requires its actual definite returned reference.");
      const path = pathOf(summary.arena.projections, role.path);
      if (typeof path !== "number") return path;
      const reserve = admit(1, 2) ?? chargeResultEntries(account, 8 + (proof === null ? 1 : 0)
        + (returned.projected === null ? 1 : 0));
      if (reserve !== null) return reserve;
      const id = cells.length;
      const next: ProjectedCellProof["row"] = { id, lifetimes: [],
        role: { kind: "projected", anchor: { kind: "held", producer: returned.producer }, path },
        occurrence: { kind: "projected", execution, point: { block, statement: null },
          source: { kind: "application", summary: summary.key, cell: result.cell } } };
      returned.projected ??= new Map();
      returned.projected.set(result.cell, id);
      cells.push(next);
      (proof ??= []).push({ row: next, onReturn: null, onUnwind: null });
    }
  }
  return { kind: "complete", value: proof };
}

export function joinReturnedFields(account: DataflowAccount, before: InitializedFields | null | undefined,
  after: InitializedFields | null): DataflowResult<InitializedFields | null> {
  if (before === undefined || before === after) return { kind: "complete", value: after };
  if (before === null || after === null) return { kind: "complete", value: null };
  return intersectInitialized(account, before, after);
}

export interface ReturnedProjections {
  readonly cells: readonly LogicalCellRow[];
  readonly contents: readonly SummaryWrite[];
  readonly unwound?: readonly SummaryWrite[];
  readonly results: readonly SummaryResultCell[];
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
      if (actual === null) continue;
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

export function finishReturnedProjections(account: DataflowAccount, execution: Execution, arena: RelationalArena,
  bodyCells: LogicalCellRow[], boundaryCount: number, result: OriginsId, scalar: OriginsId,
  fields: InitializedFields | null | undefined, applied: ProjectedCellProof[] | null,
  incoming: ReceiverFieldExits | null, admit: AdmitRelations): DataflowResult<ReturnedProjections | null> {
  const receiver = receiverExits(account, incoming);
  if (receiver.kind !== "complete") return receiver;
  if ((fields === null || fields === undefined || fields.size === 0) && applied === null && receiver.value === null)
    return { kind: "complete", value: null };
  const initial = chargeWork(account, 1);
  if (initial !== null) return initial;
  const origin = arena.origins[result];
  let selected: { readonly path: ProjectionPathId; readonly store: ProjectedStore }[] | null = null;
  if (fields !== null && fields !== undefined && origin?.kind === "complete" && !origin.includesAbsence
    && origin.producers.length !== 0) {
    let complete = true;
    for (let index = 0; index < origin.producers.length; index += 1) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const producer = origin.producers[index];
      const bound = producer === undefined ? undefined : arena.boundProducers[producer];
      if (bound === undefined || !isCreatedAt(execution.instance.body, arena.producers[bound.producer])) {
        complete = false;
        break;
      }
    }
    if (complete) for (const [path, store] of fields) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (store === null) continue;
      const retained = chargeResultEntries(account, selected === null ? 3 : 2);
      if (retained !== null) return retained;
      (selected ??= []).push({ path, store });
    }
  }
  if (selected === null && applied === null && receiver.value === null) return { kind: "complete", value: null };
  const ordered = selected === null ? null : orderedRows(selected, (first, second) => first.path - second.path, account);
  if (ordered !== null && ordered.kind !== "complete") return ordered;
  const setup = chargeWork(account, boundaryCount) ?? chargeResultEntries(account, boundaryCount + 7 + (applied === null ? 1 : 0));
  if (setup !== null) return setup;
  const cells = bodyCells.slice(0, boundaryCount);
  const contents: SummaryWrite[] = [];
  let unwound: SummaryWrite[] | undefined;
  const results: SummaryResultCell[] = [];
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
  for (const entry of ordered?.value ?? []) {
    const admitted = chargeWork(account, 2) ?? admit(1, 2) ?? chargeResultEntries(account, 12);
    if (admitted !== null) return admitted;
    const { path, store } = entry;
    const cell = addCell(path, store, { kind: "result", value: result }, scalar, null);
    results.push({ value: result, cell, path });
  }
  if (incoming !== null && receiver.value !== null) for (const row of receiver.value) {
    const store = row.onReturn ?? row.onUnwind;
    if (store === null) continue;
    const admitted = chargeWork(account, 2) ?? admit(1, 2)
      ?? chargeResultEntries(account, 11 + (row.onReturn === null ? 0 : 1) + (row.onUnwind === null ? 0 : unwound === undefined ? 3 : 1));
    if (admitted !== null) return admitted;
    addCell(row.path, store, { kind: "held", producer: incoming.receiver },
      row.onReturn === null ? null : scalar, row.onUnwind === null ? null : scalar);
  }
  return { kind: "complete", value: { cells, contents, results, proof: { body, summary },
    ...(unwound === undefined ? {} : { unwound }) } };
}

type Field = Extract<NonNullable<ReturnType<HeldProjections["places"]["get"]>>, { readonly kind: "field" }>;
type FieldRead = "initialized" | "uninitialized" | "unknown" | "outside";

export interface ProjectedFields {
  readonly join: typeof join;
  readonly equal: typeof equal;
  readonly initialize: (state: ProjectedState, call: Extract<MirTerminator, { readonly kind: "call" }>) => DataflowResult<ProjectedState>;
  readonly apply: (state: ProjectedState, place: PlaceId, binding: ProjectedBinding,
    application: AppliedSummary, arena: RelationalArena, exit: "return" | "unwind") => DataflowResult<ProjectedState>;
  readonly rebind: (state: ProjectedState, place: PlaceId, contents: HeldReference["initialContents"] | null) => DataflowResult<ProjectedState>;
  readonly incoming: (receiver: LocalId) => DataflowResult<ProjectedState>;
  readonly initialized: (state: ProjectedState, holder: LocalId) => DataflowResult<InitializedFields | null>;
  readonly statement: (state: ProjectedState, statement: MirStatement, block: BlockId, position: number) => DataflowResult<ProjectedState>;
  readonly read: (state: ProjectedState, field: Field) => DataflowResult<FieldRead>;
  readonly readAt: (state: ProjectedState, receiver: PlaceId, member: MemberSelection) => DataflowResult<FieldRead>;
  readonly returned: (state: ProjectedState, place: PlaceId) => DataflowResult<InitializedFields | null>;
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
  held: HeldReference, path: ProjectionPathId, witness: ProjectedStore | null): DataflowResult<ProjectedState> {
  const previous = held.initialized.get(path);
  if (previous !== undefined && (previous !== null || witness === null)) return complete(state);
  const size = held.initialized.size;
  const stopped = chargeWork(account, state.size + size) ?? chargeResultEntries(account, state.size + size + 4);
  if (stopped !== null) return stopped;
  const initialized = new Map(held.initialized);
  initialized.set(path, witness);
  const updated = { initialized, initialContents: held.initialContents };
  const next = new Map<LocalId, HeldReference>();
  for (const [slot, reference] of state) next.set(slot, reference === held ? updated : reference);
  return complete(next);
}

function compareStores(left: ProjectedStore, right: ProjectedStore): number {
  return left.point.block - right.point.block
    || (left.point.statement ?? -1) - (right.point.statement ?? -1)
    || (left.source.kind === "write" && right.source.kind === "write" ? left.source.place - right.source.place
      : left.source.kind === "application" && right.source.kind === "application" ? left.source.cell - right.source.cell
        : left.source.kind === "write" ? -1 : 1);
}

export function intersectInitialized(account: DataflowAccount, left: InitializedFields, right: InitializedFields):
  DataflowResult<InitializedFields> {
  const setup = chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  const initialized = new Map<ProjectionPathId, ProjectedStore | null>();
  for (const [field, witness] of left) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const other = right.get(field);
    if (other === undefined) continue;
    const kept = chargeResultEntries(account, 1);
    if (kept !== null) return kept;
    initialized.set(field, witness === null || other === null ? null
      : compareStores(witness, other) <= 0 ? witness : other);
  }
  return { kind: "complete", value: initialized };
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
      const retained = chargeResultEntries(account, matches === undefined ? 4 : 2);
      if (retained !== null) return retained;
      const initialized = intersectInitialized(account, left.initialized, right.initialized);
      if (initialized.kind !== "complete") return initialized;
      group = { initialized: initialized.value, initialContents: left.initialContents === right.initialContents ? left.initialContents : "unknown" };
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
    if (right === undefined || left.initialContents !== right.initialContents || left.initialized.size !== right.initialized.size) return false;
    const known = matches.get(left);
    if (known !== undefined) {
      if (known !== right) return false;
      continue;
    }
    if (inverse.has(right)) return false;
    for (const [field, witness] of left.initialized) {
      if (chargeWork(account, 1) !== null) return true;
      const other = right.initialized.get(field);
      if (other === undefined || (witness === null ? other !== null : other === null || compareStores(witness, other) !== 0)) return false;
    }
    if (chargeResultEntries(account, 2) !== null) return true;
    matches.set(left, right);
    inverse.set(right, left);
  }
  return true;
}

export function projectedFields(body: MirBody, account: DataflowAccount, projections: HeldProjections | null,
  applied: ReadonlySet<MemberSelection> | null, identify: (member: MemberSelection) => ProjectionPathId | DataflowStop): DataflowResult<ProjectedFields> {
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
  const readSlot = (state: ProjectedState, holder: LocalId | undefined, member: MemberSelection): DataflowResult<FieldRead> => {
    const held = holder === undefined ? undefined : state?.get(holder);
    if (held === undefined) return { kind: "complete", value: "outside" };
    const path = pathOf(member);
    if (typeof path !== "number") return path;
    return { kind: "complete", value: held.initialized.has(path) ? "initialized"
      : held.initialContents === "empty" ? "uninitialized" : held.initialContents === "incoming" ? "outside" : "unknown" };
  };
  const hold = (state: ProjectedState, slot: LocalId, contents: HeldReference["initialContents"] | null): DataflowResult<ProjectedState> => {
    if (exposed?.has(slot) === true) return complete(state);
    if (contents === null) return replace(account, state, slot, undefined);
    const group = chargeResultEntries(account, 2);
    return group ?? replace(account, state, slot, { initialized: new Map(), initialContents: contents });
  };
  const initialized = (state: ProjectedState, slot: LocalId): DataflowResult<InitializedFields | null> => {
    if (state === null) return { kind: "complete", value: null };
    const admission = chargeWork(account, 1);
    return admission ?? { kind: "complete", value: state.get(slot)?.initialized ?? null };
  };
  let declaredFields: Map<DefId, MemberSelection[]> | null = null;
  const initialize = (state: ProjectedState, call: Extract<MirTerminator, { readonly kind: "call" }>): DataflowResult<ProjectedState> => {
    if (state === null || projections === null && applied === null || call.destination === null || call.callee.kind !== "construction") return complete(state);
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
      const fields = new Map<DefId, MemberSelection[]>();
      const index = (member: MemberSelection): DataflowStop | null => {
        const { primary: declaration, selectedDeclarations } = member.decision;
        if (declaration === null || selectedDeclarations.length !== 1 || selectedDeclarations[0] !== declaration) return null;
        const qualified = chargeWork(account, declaration.length);
        if (qualified !== null) return qualified;
        const existing = fields.get(declaration);
        const retained = chargeResultEntries(account, existing === undefined ? 3 : 1);
        if (retained !== null) return retained;
        if (existing === undefined) fields.set(declaration, [member]);
        else existing.push(member);
        return null;
      };
      if (projections !== null) for (const field of projections.places.values()) {
        const visit = chargeWork(account, 1);
        if (visit !== null) return visit;
        if (field.kind !== "field" || field.value !== "scalar") continue;
        const retained = index(field.member);
        if (retained !== null) return retained;
      }
      if (applied !== null) for (const member of applied) {
        const visit = chargeWork(account, 1);
        if (visit !== null) return visit;
        const retained = index(member);
        if (retained !== null) return retained;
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
      if (choice === undefined || destination.storage !== (choice.decision.read ?? choice.decision.write)) continue;
      const qualifier = admitBindingIdentity(choice.decision.bindings, account);
      if (qualifier !== null) return qualifier;
      if (bindingVectorKey(choice.decision.bindings) !== key) continue;
      const path = pathOf(choice);
      if (typeof path !== "number") return path;
      const reference = holder === undefined ? undefined : current.get(holder);
      if (reference === undefined) return complete(current);
      const written = store(account, current, reference, path, null);
      if (written.kind !== "complete" || written.value === null) return written;
      current = written.value;
    }
    return complete(current);
  };
  return { kind: "complete", value: {
    join, equal, initialize,
    apply(state, place, binding, application, arena, exit) {
      if (binding.projected === null || state === null) return complete(state);
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const slot = local(place);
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
        if (role.anchor.producer !== binding.producer || occurrence.point.block !== application.at.point.block
          || write.value.includesAbsence || write.value.boundaries.length !== 0
          || write.value.caller.length !== 0 || write.value.callee.length !== 0)
          return bodyFrontier("An applied scalar result projection needs the exact completed caller binding and value.");
        const held = current.get(slot);
        if (held === undefined) return bodyFrontier("The normal result retains its newly held reference.");
        const kept = chargeResultEntries(account, 1);
        if (kept !== null) return kept;
        const stored = store(account, current, held, role.path, { point: occurrence.point, source: occurrence.source });
        if (stored.kind !== "complete" || stored.value === null) return stored;
        current = stored.value;
      }
      return complete(current);
    },
    rebind(state, place, contents) {
      if (state === null && contents === null) return complete(state);
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const slot = local(place);
      return slot === undefined ? complete(state) : hold(state, slot, contents);
    },
    incoming(receiver) {
      const work = chargeWork(account, 1);
      return work ?? hold(null, receiver, "incoming");
    },
    initialized,
    statement(state: ProjectedState, statement: MirStatement, block: BlockId, position: number): DataflowResult<ProjectedState> {
      if (state === null) return complete(state);
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (statement.kind === "storage-live" || statement.kind === "storage-dead")
        return replace(account, state, statement.local, undefined);
      if (statement.kind !== "assign") return complete(state);
      const field = projections?.places.get(statement.place);
      if (field?.kind === "field" && field.value === "scalar") {
        const held = state.get(field.holder);
        if (held === undefined) return complete(state);
        const path = pathOf(field.member);
        if (typeof path !== "number") return path;
        if (held.initialized.get(path) != null) return complete(state);
        const witness = chargeResultEntries(account, 3);
        return witness ?? store(account, state, held, path, {
          point: { block, statement: position }, source: { kind: "write", place: statement.place },
        });
      }
      const slot = local(statement.place);
      if (slot === undefined || exposed?.has(slot) === true) return complete(state);
      const source = statement.value.kind === "use" && statement.value.operand.kind === "place" ? local(statement.value.operand.place) : undefined;
      return replace(account, state, slot, source === undefined ? undefined : state.get(source));
    },
    returned(state, place) {
      if (state === null) return { kind: "complete", value: null };
      const admission = chargeWork(account, 1);
      if (admission !== null) return admission;
      const slot = local(place);
      return { kind: "complete", value: slot === undefined ? null : state.get(slot)?.initialized ?? null };
    },
    read(state, field) {
      if (state === null || field.value !== "scalar") return { kind: "complete", value: "outside" };
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      return readSlot(state, field.holder, field.member);
    },
    readAt(state, receiver, member) {
      const prior = accountFailure(account);
      if (prior !== null) return prior;
      if (state === null) return { kind: "complete", value: "outside" };
      const work = chargeWork(account, 1);
      return work ?? readSlot(state, local(receiver), member);
    },
  } };
}
