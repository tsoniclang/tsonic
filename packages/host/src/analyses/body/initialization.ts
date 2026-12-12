import type { DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { Cause, Diagnostic, DiagnosticCode, ErrorValue, UnitAnswerPosition, UnitDiagnostic, UnitPosition, UnitRef } from "../../diag/contract.js";
import { hostDiagnosticCode, requirePresent } from "../../diag/index.js";
import type { BlockId, BoundProducerId, NodeId, NodeRef, Origin, OriginsId, PlaceId, ProjectionPathId, ValueContextId } from "../../ids/contract.js";
import { boundProducerId } from "../../ids/index.js";
import type { BoundProducerRef, CapturedValue, FieldInputSubject, InitializationPoint, InitializationRow, InitializationTable, InitializationWitness, MirPoint, RelationalArena, RelationalOwner, Summary, SummaryApplicationInput } from "../../ir-facts/contract.js";
import { admitSummaryIdentity } from "../../ir-facts/index.js";
import type { MirBody, MirTerminator } from "../../ir-mir/contract.js";
import type { Execution, HandleActivation } from "../../ir-types/contract.js";
import { executionKey } from "../../ir-types/index.js";
import type { BodyRoundDeps, BodyRoundResult } from "./contract.js";
import { bodyFrontier, readLocal } from "./places.js";
import type { StaticCalleeCells } from "./static-calls.js";
import type { FormedInputs, ReceivedHandle, ReceivedHandles } from "./created-results.js";
import { visitSavedFieldInputs } from "./created-results.js";

export interface UninitializedRead {
  readonly storage: number;
  readonly kind: "local" | "field";
  readonly origin: Origin;
  readonly declaration: Origin | null;
}

export function recordUninitializedRead(deps: BodyRoundDeps, mir: MirBody, reads: Map<NodeId, UninitializedRead> | null,
  node: NodeId, local: number, origin: Origin): DataflowResult<Map<NodeId, UninitializedRead>> {
  return recordStorageRead(deps, mir, reads, node, local, origin);
}

export function recordUninitializedField(deps: BodyRoundDeps, reads: Map<NodeId, UninitializedRead> | null,
  node: NodeId, place: PlaceId, origin: Origin): DataflowResult<Map<NodeId, UninitializedRead>> {
  return recordStorageRead(deps, null, reads, node, place, origin);
}

function recordStorageRead(deps: BodyRoundDeps, mir: MirBody | null, reads: Map<NodeId, UninitializedRead> | null, node: NodeId,
  storage: number, origin: Origin): DataflowResult<Map<NodeId, UninitializedRead>> {
  const admission = chargeWork(deps.account, 2) ?? chargeResultEntries(deps.account, 1);
  if (admission !== null) return admission;
  const kind = mir === null ? "field" : "local";
  if (reads !== null) {
    const previous = reads.get(node);
    if (previous !== undefined) {
      if (previous.kind !== kind || previous.storage !== storage)
        return bodyFrontier(kind === "local" ? "One actual read occurrence retains the same lowered storage local."
          : "One actual read occurrence retains the same lowered field place.");
      return { kind: "complete", value: reads };
    }
  }
  const growth = chargeResultEntries(deps.account, reads === null ? 3 : 2);
  if (growth !== null) return growth;
  const declaration = mir === null ? null : requirePresent(mir.locals[storage], { owner: "analyses/body", query: null, origin,
    message: "An unmet own-storage read retains its actual lowered local." }).origin;
  const retained = reads ?? new Map();
  retained.set(node, { kind, storage, origin, declaration });
  return { kind: "complete", value: retained };
}

function uninitializedDiagnostic(unit: UnitRef, origin: Origin, declaration: Origin | null): UnitDiagnostic {
  const name = hostDiagnosticCode("TSONIC_READ_BEFORE_INITIALIZATION");
  const code: DiagnosticCode = { kind: "host", name, rendered: name };
  return { identity: { kind: "host", unit, code: name }, diagnostic: { code, severity: "error", site: { kind: "source", origin },
    source: "analyses/body", evidence: [], message: "The execution reads its own storage before initialization.", arguments: [],
    related: declaration === null ? [] : [{ code, site: { kind: "source", origin: declaration }, message: "The storage is introduced here." }], fix: null } };
}

export interface PlacedInitializationRead {
  readonly node: NodeRef;
  readonly point: MirPoint;
  readonly origin: Origin;
}

export function initializationError(deps: BodyRoundDeps, execution: Execution, reads: ReadonlyMap<NodeId, UninitializedRead> | null,
  placed: PlacedInitializationRead | null, dependency: readonly UnitRef[]): BodyRoundResult {
  const count = reads?.size ?? 0;
  const allocation = chargeWork(deps.account, 2 + count * 3 + (placed === null ? 0 : 5))
    ?? chargeResultEntries(deps.account, 8 + count * 15 + (placed === null ? 0 : 11))
    ?? admitSummaryIdentity({ kind: "body", execution }, deps.account);
  if (allocation !== null) return allocation;
  const key = executionKey(execution);
  const positions: UnitAnswerPosition[] = [];
  const diagnostics: Diagnostic[] = [];
  const emissions: UnitDiagnostic[] = [];
  const causes: Cause[] = [];
  if (reads !== null) for (const [node, read] of reads) {
    const position: UnitPosition = { kind: "execution-source-node", execution: key, node: { body: execution.instance.body, node } };
    const unit = { request: deps.unit, position };
    const emission = uninitializedDiagnostic(unit, read.origin, read.declaration);
    const error: ErrorValue = { kind: "error", causes: [{ kind: "diagnostic", diagnostic: emission.identity }] };
    positions.push({ position, error });
    diagnostics.push(emission.diagnostic);
    emissions.push(emission);
    causes.push({ kind: "unit", unit });
  }
  const result: UnitPosition = { kind: "execution-result", execution: key };
  if (placed !== null) {
    if (placed.node.body !== execution.instance.body || placed.point.statement !== null || reads?.has(placed.node.node) === true)
      return bodyFrontier("A placed initialization detector requires a distinct actual call occurrence of the executing body.");
    const position: UnitPosition = { kind: "execution-source-node", execution: key, node: placed.node };
    const unit = { request: deps.unit, position };
    const emission = uninitializedDiagnostic(unit, placed.origin, null);
    diagnostics.push(emission.diagnostic);
    emissions.push(emission);
    positions.push({ position, error: { kind: "error", causes: [{ kind: "diagnostic", diagnostic: emission.identity }] } });
    causes.push({ kind: "unit", unit });
  }
  for (let index = 0; index < dependency.length; index += 1) {
    const admitted = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
    if (admitted !== null) return admitted;
    const unit = dependency[index];
    if (unit === undefined) return bodyFrontier("An absorbed initialization cause must name its actual ground.");
    causes.push({ kind: "unit", unit });
  }
  const [first, ...rest] = causes;
  const error: ErrorValue = { kind: "error", causes: [requirePresent(first, { owner: "analyses/body", query: null,
    origin: null, message: "An unsuccessful execution retains its actual initialization cause." }), ...rest] };
  positions.push({ position: result, error });
  return { kind: "complete", value: { kind: "ok", value: error, diagnostics, emissions, positions } };
}

function constantPointState(deps: BodyRoundDeps, table: InitializationTable, first: number):
  DataflowResult<{ readonly otherwise: boolean; readonly cells: ReadonlyMap<number, boolean> }> {
  const start = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
  if (start !== null) return start;
  if (table.events.length !== 0)
    return bodyFrontier("Initialization requires the actual completion-event substitution for this call's point state.");
  const initial = requirePresent(table.rows[first], { owner: "analyses/body", query: null, origin: null,
    message: "An actual initialization point retains its canonical default row." });
  if (initial.cell !== null || initial.condition !== 0 && initial.condition !== 1)
    return bodyFrontier("Initialization requires the actual constant point-state condition and default.");
  const cells = new Map<number, boolean>();
  for (let index = first + 1; index < table.rows.length; index += 1) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const row = requirePresent(table.rows[index], { owner: "analyses/body", query: null, origin: null,
      message: "A point's sparse state retains its actual dense row inventory." });
    if (row.point !== initial.point) break;
    if (row.cell === null || row.condition !== 0 && row.condition !== 1)
      return bodyFrontier("Initialization requires the actual constant point-state condition and default.");
    const entry = chargeResultEntries(deps.account, 1);
    if (entry !== null) return entry;
    cells.set(row.cell, row.condition === 1);
  }
  return { kind: "complete", value: { otherwise: initial.condition === 1, cells } };
}

export function lexicalCapturePlace(deps: BodyRoundDeps, mir: MirBody,
  operation: Extract<MirTerminator, { readonly kind: "call" }>, summary: Summary, binding: number | CapturedValue): DataflowResult<PlaceId> {
  const paid = chargeWork(deps.account, 4);
  if (paid !== null) return paid;
  const slot = typeof binding === "number" ? summary.arena.cells[binding] : undefined;
  if (operation.callee.kind !== "indirect" || summary.key.kind !== "body"
    || typeof binding === "number" && (slot?.role.kind !== "capture" || slot.occurrence.kind !== "entry"))
    return bodyFrontier("A managed capture belongs to a selected code entry and a captured slot.");
  const dispatch = deps.dispatchAt(operation.tir, "code");
  if (dispatch.kind !== "complete") return dispatch;
  const owner = dispatch.value?.lexicalOwner;
  const target = dispatch.value?.target;
  if (owner === undefined || target?.kind !== "body")
    return bodyFrontier("A managed location needs its actual lexical activation, not only a reached code signature.");
  const entry = slot?.occurrence.kind === "entry" ? slot.occurrence : null;
  const execution = entry?.execution ?? summary.key.execution;
  const read = admitSummaryIdentity(target, deps.account) ?? admitSummaryIdentity({ kind: "body", execution }, deps.account)
    ?? chargeWork(deps.account, 4 + owner.length);
  if (read !== null) return read;
  if (executionKey(target.execution) !== executionKey(execution))
    return bodyFrontier("A managed capture must belong to the reached execution.");
  const locals = deps.mirBody(target.execution.instance)?.locals;
  let captured = entry === null ? undefined : locals?.[entry.local];
  if (typeof binding !== "number" && locals !== undefined) {
    for (let index = 0; index < locals.length; index += 1) {
      const cost = chargeWork(deps.account, 2);
      if (cost !== null) return cost;
      const candidate = locals[index];
      if (candidate?.role.kind === "capture" && candidate.role.index === binding.index) {
        captured = candidate;
        break;
      }
    }
  }
  const source = captured?.source;
  const ordinal = typeof binding !== "number" ? binding.index : slot?.role.kind === "capture" ? slot.role.index : null;
  if (captured?.role.kind !== "capture" || captured.mode !== (entry === null ? "captured-value" : "captured-location") || captured.role.index !== ordinal
    || source == null || source.body !== owner)
    return bodyFrontier("A managed location requires its actual qualified source binding.");
  for (let index = 0; index < mir.places.length; index += 1) {
    const inspect = chargeWork(deps.account, 3);
    if (inspect !== null) return inspect;
    const place = mir.places[index];
    if (place?.base.kind !== "local") continue;
    const local = mir.locals[place.base.local];
    if (local?.source?.local !== source.local) continue;
    const match = chargeWork(deps.account, 2 + owner.length);
    if (match !== null) return match;
    if (local.source.body !== owner) continue;
    if (local.storage !== captured.storage || place.storage !== local.storage
      || (owner === mir.body ? local.role.kind !== "user" && local.role.kind !== "parameter" : local.mode !== captured.mode))
      return bodyFrontier("A managed location needs the caller's actual shared storage.");
    return { kind: "complete", value: place.id };
  }
  return bodyFrontier("A managed location requires a caller place for its lexical binding.");
}

export function callSlotAt(deps: BodyRoundDeps, mir: MirBody,
  operation: Extract<MirTerminator, { readonly kind: "call" }>, summary: Summary, cell: number,
  staticSlot: StaticCalleeCells | null): DataflowResult<number> {
  const read = chargeWork(deps.account, 3);
  if (read !== null) return read;
  const selected = summary.arena.cells[cell];
  if (selected?.role.kind === "static") {
    const slot = staticSlot?.(summary, cell);
    if (slot === undefined) return bodyFrontier("Initialization requires the actual static-slot binding for this callee declaration.");
    return { kind: "complete", value: slot };
  }
  if (selected?.role.kind === "capture" && operation.callee.kind === "indirect") {
    const place = lexicalCapturePlace(deps, mir, operation, summary, cell);
    return place.kind !== "complete" ? place : { kind: "complete", value: readLocal(mir, { kind: "place", place: place.value }) };
  }
  const capture = selected?.role.kind === "capture" && operation.callee.kind === "body"
    ? operation.callee.captures[selected.role.index] : undefined;
  if (capture === undefined)
    return bodyFrontier("Initialization requires the actual immediate captured-slot binding for this callee cell.");
  return { kind: "complete", value: readLocal(mir, { kind: "place", place: capture.place }) };
}

export function callExitAssigned(deps: BodyRoundDeps, mir: MirBody,
  operation: Extract<MirTerminator, { readonly kind: "call" }>, summary: Summary,
  assigned: ReadonlySet<number>, kind: "return" | "unwind", staticSlot: StaticCalleeCells | null = null): DataflowResult<ReadonlySet<number>> {
  const read = chargeWork(deps.account, 1);
  if (read !== null) return read;
  const table = summary.initialization;
  if (table.cells.length === 0) return { kind: "complete", value: assigned };
  let first: number | null = null;
  for (let index = 0; index < table.rows.length; index += 1) {
    const read = chargeWork(deps.account, 2);
    if (read !== null) return read;
    const row = requirePresent(table.rows[index], { owner: "analyses/body", query: null, origin: null,
      message: "A finite callee exit retains its actual initialization table rows." });
    if (row.cell === null && table.points[row.point]?.kind === kind) { first = index; break; }
  }
  if (first === null) return bodyFrontier(`Initialization requires the actual finite-${kind} point state for this callee.`);
  const state = constantPointState(deps, table, first);
  if (state.kind !== "complete") return state;
  let next: Set<number> | null = null;
  for (let formal = 0; formal < table.cells.length; formal += 1) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    if (!(state.value.cells.get(formal) ?? state.value.otherwise)) continue;
    const source = requirePresent(table.cells[formal], { owner: "analyses/body", query: null, origin: null,
      message: "A guaranteed finite exit state retains its actual source cell." });
    const local = callSlotAt(deps, mir, operation, summary, source, staticSlot);
    if (local.kind !== "complete") return local;
    if ((next ?? assigned).has(local.value)) continue;
    if (next === null) {
      const copy = chargeWork(deps.account, assigned.size) ?? chargeResultEntries(deps.account, assigned.size + 1);
      if (copy !== null) return copy;
      next = new Set(assigned);
    }
    const growth = chargeResultEntries(deps.account, 1);
    if (growth !== null) return growth;
    next.add(local.value);
  }
  return { kind: "complete", value: next ?? assigned };
}

export function sourceNeedAssigned(deps: BodyRoundDeps, summary: Summary, first: number,
  localOf: (source: number) => DataflowResult<number>,
  assigned: ReadonlySet<number>): DataflowResult<ReadonlySet<number>> {
  const prior = accountFailure(deps.account);
  if (prior !== null) return prior;
  const state = constantPointState(deps, summary.initialization, first);
  if (state.kind !== "complete") return state;
  let next: Set<number> | null = null;
  for (let formal = 0; formal < summary.initialization.cells.length; formal += 1) {
    const read = chargeWork(deps.account, 3);
    if (read !== null) return read;
    if (!(state.value.cells.get(formal) ?? state.value.otherwise)) continue;
    const source = requirePresent(summary.initialization.cells[formal], { owner: "analyses/body", query: null, origin: null,
      message: "A read point's sibling state retains its actual source cell." });
    const selected = localOf(source);
    if (selected.kind !== "complete") return selected;
    const local = selected.value;
    if ((next ?? assigned).has(local)) continue;
    if (next === null) {
      const copy = chargeWork(deps.account, assigned.size) ?? chargeResultEntries(deps.account, assigned.size + 1);
      if (copy !== null) return copy;
      next = new Set(assigned);
    }
    const entry = chargeResultEntries(deps.account, 1);
    if (entry !== null) return entry;
    next.add(local);
  }
  return { kind: "complete", value: next ?? assigned };
}

function recordDefaultPoint(deps: BodyRoundDeps, points: InitializationPoint[], rows: InitializationRow[],
  point: InitializationPoint): number | DataflowStop {
  const growth = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 2);
  if (growth !== null) return growth;
  const index = points.length;
  points.push(point);
  rows.push({ point: index, cell: null, condition: 0 });
  return index;
}

export function recordInitializationPoint(deps: BodyRoundDeps, points: InitializationPoint[], rows: InitializationRow[],
  point: InitializationPoint, captures: readonly number[], assigned: ReadonlySet<number>): DataflowStop | null {
  const index = recordDefaultPoint(deps, points, rows, point);
  if (typeof index !== "number") return index;
  for (let cell = 0; cell < captures.length; cell += 1) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const local = requirePresent(captures[cell], { owner: "analyses/body", query: null, origin: null,
      message: "A point state retains every actual dense capture cell's executing local." });
    if (!assigned.has(local)) continue;
    const row = chargeResultEntries(deps.account, 1);
    if (row !== null) return row;
    rows.push({ point: index, cell, condition: 1 });
  }
  return null;
}

export interface FormedHandle {
  readonly computation: Execution;
  readonly activation: HandleActivation;
  readonly inputs: FormedInputs | null;
  readonly block: BlockId;
  readonly call: Extract<MirTerminator, { readonly kind: "call" }>;
  readonly summary: Summary | null;
  readonly bound: BoundProducerId;
  readonly origins: OriginsId;
  readonly context: ValueContextId;
  cells: SummaryApplicationInput["cells"] | null;
  exits: HandleExits | null;
}

type HandleExits = { readonly returned: ReadonlySet<number>; readonly unwound: ReadonlySet<number> };

export function heldHandleOf(deps: BodyRoundDeps, arena: RelationalArena, handles: ReadonlyMap<BlockId, FormedHandle> | null,
  received: ReadonlyMap<BlockId, ReceivedHandles> | null, bound: BoundProducerId | undefined): DataflowResult<FormedHandle | ReceivedHandle | null> {
  const read = chargeWork(deps.account, 5);
  if (read !== null) return read;
  const subject = bound === undefined ? undefined : arena.boundProducers[bound];
  const producer = subject === undefined ? undefined : arena.producers[subject.producer];
  if (bound === undefined || subject?.id !== bound || producer === undefined)
    return bodyFrontier("Every driven alternative retains its exact bound producer.");
  if (producer.kind === "returned-handle") {
    const lookup = chargeWork(deps.account, 5);
    if (lookup !== null) return lookup;
    const value = received?.get(producer.block)?.subjects.get(producer.source);
    if (value?.producer !== bound || value.context !== subject.context)
      return bodyFrontier("A driven returned handle retains its exact receiving site and saved context.");
    return { kind: "complete", value };
  }
  if (producer.kind !== "handle-formation") return { kind: "complete", value: null };
  const select = chargeWork(deps.account, 4);
  if (select !== null) return select;
  const handle = handles?.get(producer.block);
  if (handle?.bound !== bound || handle.context !== subject.context)
    return bodyFrontier("A local driven handle retains its original forming call and context.");
  return { kind: "complete", value: handle };
}

function boundHandleExits(deps: BodyRoundDeps, mir: MirBody, handle: FormedHandle,
  statics: StaticCalleeCells | null): DataflowResult<HandleExits> {
  const read = chargeWork(deps.account, 2);
  if (read !== null) return read;
  if (handle.exits !== null) return { kind: "complete", value: handle.exits };
  const keep = chargeResultEntries(deps.account, 2);
  if (keep !== null) return keep;
  const empty = new Set<number>();
  const summary = handle.summary;
  const returned = summary?.returns === true ? callExitAssigned(deps, mir, handle.call, summary, empty, "return", statics) : null;
  if (returned !== null && returned.kind !== "complete") return returned;
  const unwound = summary?.unwinds === true ? callExitAssigned(deps, mir, handle.call, summary, empty, "unwind", statics) : null;
  if (unwound !== null && unwound.kind !== "complete") return unwound;
  handle.exits = { returned: returned?.value ?? empty, unwound: unwound?.value ?? empty };
  return { kind: "complete", value: handle.exits };
}

export function awaitedExitAssigned(deps: BodyRoundDeps, mir: MirBody, arena: RelationalArena, value: OriginsId,
  handles: ReadonlyMap<BlockId, FormedHandle> | null, received: ReadonlyMap<BlockId, ReceivedHandles> | null, exit: "return" | "unwind", before: ReadonlySet<number>,
  statics: StaticCalleeCells): DataflowResult<ReadonlySet<number>> {
  const entry = chargeWork(deps.account, 4);
  if (entry !== null) return entry;
  const origins = arena.origins[value];
  if (origins?.id !== value) return bodyFrontier("An awaited operand retains its actual solved Origins.");
  if (origins.kind !== "complete" || origins.includesAbsence) return { kind: "complete", value: before };
  const alternatives = origins.producers;
  let common: ReadonlySet<number> | null = null;
  for (let index = 0; index < alternatives.length; index++) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const selected = heldHandleOf(deps, arena, handles, received, alternatives[index]);
    if (selected.kind !== "complete") return selected;
    if (selected.value === null) return { kind: "complete", value: before };
    const pair = "effects" in selected.value ? null : boundHandleExits(deps, mir, selected.value, statics);
    if (pair !== null && pair.kind !== "complete") return pair;
    const exits = pair?.value ?? ("effects" in selected.value ? selected.value.effects : null);
    const credited = exit === "return" ? exits?.returned : exits?.unwound;
    if (credited == null) return bodyFrontier("An awaited handle retains its own bound completion state.");
    if (credited.size === 0) return { kind: "complete", value: before };
    if (common === null) common = credited;
    else {
      const keep = chargeResultEntries(deps.account, 1);
      if (keep !== null) return keep;
      const shared = new Set<number>();
      for (const slot of common) {
        const work = chargeWork(deps.account, 1);
        if (work !== null) return work;
        if (!credited.has(slot)) continue;
        const store = chargeResultEntries(deps.account, 1);
        if (store !== null) return store;
        shared.add(slot);
      }
      if (shared.size === 0) return { kind: "complete", value: before };
      common = shared;
    }
  }
  if (common === null) return { kind: "complete", value: before };
  return creditAssigned(deps, before, common);
}

export function creditAssigned(deps: BodyRoundDeps, before: ReadonlySet<number>, credits: ReadonlySet<number>): DataflowResult<ReadonlySet<number>> {
  let after: Set<number> | null = null;
  for (const slot of credits) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    if (before.has(slot)) continue;
    if (after === null) {
      const copy = chargeWork(deps.account, before.size) ?? chargeResultEntries(deps.account, before.size + 1);
      if (copy !== null) return copy;
      after = new Set(before);
    }
    const grow = chargeResultEntries(deps.account, 1);
    if (grow !== null) return grow;
    after.add(slot);
  }
  return { kind: "complete", value: after ?? before };
}

export function recordHandleCompletions(deps: BodyRoundDeps, mir: MirBody, summary: Summary, handles: ReadonlyMap<BlockId, FormedHandle> | null,
  received: ReadonlyMap<BlockId, ReceivedHandles> | null, localSubjects: number,
  points: InitializationPoint[], rows: InitializationRow[], slots: readonly number[], statics: StaticCalleeCells | null,
  formalOf: (local: number) => number | null,
  pathOf: (call: FormedHandle["call"], source: Summary, path: ProjectionPathId, slot: FieldInputSubject) => ProjectionPathId | DataflowStop):
  DataflowStop | null {
  const setup = chargeWork(deps.account, 2) ?? chargeResultEntries(deps.account, 1);
  if (setup !== null) return setup;
  const escaping = new Set<BoundProducerId>();
  const remember = (value: OriginsId): DataflowStop | null => {
    const work = chargeWork(deps.account, 1);
    if (work !== null) return work;
    const origins = summary.arena.origins[value];
    if (origins?.id !== value) return bodyFrontier("An escaping handle retains the actual boundary value.");
    const producers = origins.producers;
    for (let index = 0; index < producers.length; index++) {
      const read = chargeWork(deps.account, 3);
      if (read !== null) return read;
      const bound = producers[index];
      if (bound === undefined) return bodyFrontier("An escaping value retains each bound producer.");
      const subject = summary.arena.boundProducers[bound];
      if (subject?.id !== bound) continue;
      const kind = summary.arena.producers[subject.producer]?.kind;
      if (kind !== "handle-formation" && kind !== "returned-handle" || escaping.has(bound)) continue;
      const keep = chargeResultEntries(deps.account, 1);
      if (keep !== null) return keep;
      escaping.add(bound);
    }
    return null;
  };
  const value = remember(summary.result) ?? remember(summary.thrown);
  if (value !== null) return value;
  for (const writes of [summary.writes, summary.concurrentWrites, summary.contentsOnReturn, summary.contentsOnUnwind]) {
    for (let index = 0; index < writes.length; index++) {
      const read = chargeWork(deps.account, 1);
      if (read !== null) return read;
      const write = writes[index];
      if (write === undefined) return bodyFrontier("A handle written out of its creator retains the selected write.");
      const stop = remember(write.value);
      if (stop !== null) return stop;
    }
  }
  if (escaping.size === 0) return null;
  const setupExits = chargeResultEntries(deps.account, 1);
  if (setupExits !== null) return setupExits;
  const owner: RelationalOwner = { kind: "summary", key: summary.key };
  let noAssignedCells: ReadonlySet<number> | null = null;
  const complete = (reference: BoundProducerRef, computation: Execution,
    normal: ReadonlySet<number>, abrupt: ReadonlySet<number>): DataflowStop | null => {
    for (const exit of handleExits) {
      const stopped = recordInitializationPoint(deps, points, rows, { kind: "completed", handle: reference, computation, exit }, slots,
        exit === "return" ? normal : abrupt);
      if (stopped !== null) return stopped;
    }
    return null;
  };
  const recordCell = (handle: BoundProducerRef, row: number, local: number, read: InitializationWitness["read"],
    state: ReadonlySet<number>): DataflowStop | null => {
    if (state.has(local)) return null;
    const cell = formalOf(local);
    if (cell === null) return bodyFrontier("An escaping deferred cell retains its actual boundary location.");
    const keep = chargeWork(deps.account, 3) ?? chargeResultEntries(deps.account, 1);
    if (keep !== null) return keep;
    return recordInitializationPoint(deps, points, rows, { kind: "drive-cell-need", handle, row, cell, read }, slots, state);
  };
  if (handles !== null) for (const handle of handles.values()) {
    const work = chargeWork(deps.account, 2);
    if (work !== null) return work;
    if (!escaping.has(handle.bound)) continue;
    const keep = chargeWork(deps.account, 4) ?? chargeResultEntries(deps.account, 3);
    if (keep !== null) return keep;
    const reference = { owner, producer: handle.bound };
    if (handle.activation === "when-first-driven" && handle.summary !== null) {
      const inspect = chargeWork(deps.account, 2);
      if (inspect !== null) return inspect;
      const computation = handle.summary;
      if (computation.arena.projections.length !== 0 || computation.initialization.cells.length !== 0) {
        const table = computation.initialization;
        for (let ordinal = 0; ordinal < table.rows.length; ordinal++) {
          const admission = chargeWork(deps.account, 3);
          if (admission !== null) return admission;
          const row = table.rows[ordinal];
          if (row === undefined) return bodyFrontier("A deferred field input retains its actual initialization row.");
          if (row.cell !== null || row.condition !== 0) continue;
          const need = table.points[row.point];
          if (need?.kind === "need") {
            const debit = chargeWork(deps.account, 2);
            if (debit !== null) return debit;
            const cell = table.cells[need.cell];
            if (cell === undefined) return bodyFrontier("A deferred read retains its actual source cell.");
            const localOf = (source: number) => callSlotAt(deps, mir, handle.call, computation, source, statics);
            const local = localOf(cell);
            if (local.kind !== "complete") return local;
            if (noAssignedCells === null) {
              const keep = chargeResultEntries(deps.account, 1);
              if (keep !== null) return keep;
              noAssignedCells = new Set();
            }
            const state = sourceNeedAssigned(deps, computation, ordinal, localOf, noAssignedCells);
            if (state.kind !== "complete") return state;
            const stop = recordCell(reference, ordinal, local.value, need.witness.read, state.value);
            if (stop !== null) return stop;
            continue;
          }
          if (need?.kind !== "field-need") continue;
          const path = pathOf(handle.call, computation, need.path, need.subject);
          if (typeof path !== "number") return path;
          const append = chargeWork(deps.account, 3) ?? chargeResultEntries(deps.account, 4);
          if (append !== null) return append;
          const added = recordDefaultPoint(deps, points, rows, { kind: "drive-field-need", handle: reference, row: ordinal,
            input: need.subject, path, read: need.witness.read });
          if (typeof added !== "number") return added;
        }
      }
    }
    const pair = boundHandleExits(deps, mir, handle, statics);
    if (pair.kind !== "complete") return pair;
    const finished = complete(reference, handle.computation, pair.value.returned, pair.value.unwound);
    if (finished !== null) return finished;
  }
  if (received !== null) for (const [block, factory] of received) {
    const open = chargeWork(deps.account, 2);
    if (open !== null) return open;
    for (const handle of factory.subjects.values()) {
      const lookup = chargeWork(deps.account, 2);
      if (lookup !== null) return lookup;
      const producer = boundProducerId(handle.producer - localSubjects);
      if (!escaping.has(producer)) continue;
      const keep = chargeWork(deps.account, 10) ?? chargeResultEntries(deps.account, 3);
      if (keep !== null) return keep;
      const bound = summary.arena.boundProducers[producer];
      const call = mir.blocks[block]?.terminator;
      const effects = handle.effects;
      if (bound?.id !== producer || call?.kind !== "call" || effects === null || effects.computation === null
        || effects.returned === null || effects.unwound === null) return bodyFrontier("An escaping received handle retains its selected factory and both completion proofs.");
      const reference = { owner, producer };
      for (let index = 0; index < effects.needs.length; index++) {
        const read = chargeWork(deps.account, 5);
        if (read !== null) return read;
        const field = effects.needs[index];
        if (field === undefined) return bodyFrontier("An escaping handle retains its original deferred field.");
        if (field.kind === "cell") {
          const stop = recordCell(reference, field.point.row, field.slot, field.point.read, field.credited);
          if (stop !== null) return stop;
          continue;
        }
        let path: ProjectionPathId | null = null;
        const visited = visitSavedFieldInputs(deps, factory.summary, handle, field.input, subject => {
          const projected = pathOf(call, factory.summary, field.path, subject);
          if (typeof projected !== "number") return projected;
          if (path !== null && path !== projected) return bodyFrontier("One saved field read retains its actual projection through the call.");
          path = projected;
          return null;
        });
        if (visited !== null) return visited;
        if (path === null) return bodyFrontier("A forwarded deferred read has an actual caller projection.");
        const append = chargeResultEntries(deps.account, 4);
        if (append !== null) return append;
        const added = recordDefaultPoint(deps, points, rows, { kind: "drive-field-need", handle: reference, row: field.row, input: field.input, path, read: field.read });
        if (typeof added !== "number") return added;
      }
      const finished = complete(reference, effects.computation, effects.returned, effects.unwound);
      if (finished !== null) return finished;
    }
  }
  return null;
}
const handleExits: readonly ("return" | "unwind")[] = ["return", "unwind"];

export function cellMustAtExit(deps: BodyRoundDeps, captures: readonly number[], assigned: ReadonlySet<number>,
  previous: ReadonlySet<number> | null): DataflowResult<ReadonlySet<number>> {
  const prior = accountFailure(deps.account);
  if (prior !== null) return prior;
  const growth = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
  if (growth !== null) return growth;
  const next = new Set<number>();
  for (const local of captures) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    if (!assigned.has(local) || previous !== null && !previous.has(local)) continue;
    const entry = chargeResultEntries(deps.account, 1);
    if (entry !== null) return entry;
    next.add(local);
  }
  return { kind: "complete", value: next };
}
