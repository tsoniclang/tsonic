import type { DataflowResult, DataflowStop, FlowSolution, ForwardProblem } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork, solve } from "../../dataflow/index.js";
import { requirePresent } from "../../diag/index.js";
import type { BlockId, BoundProducerId, LocalId, OpenBoundaryId, OriginsId, PlaceId, ProjectionPathId, TyId } from "../../ids/contract.js";
import { originsId } from "../../ids/index.js";
import type { AppliedOriginsValue, AppliedProducerValue, AppliedSummary, RelationalArena, Summary } from "../../ir-facts/contract.js";
import type { AppliedFieldRetention, CallCaptureTransport, IncomingValue, ReadAppliedValue } from "./calls.js";
import type { MirCompletionState, MirOperand, MirPendingCompletion, MirStatement, MirTerminator, MirUnwind } from "../../ir-mir/contract.js";
import { transferMirCompletion, visitMirControlEdges } from "../../ir-mir/index.js";
import type { BodyRoundDeps, BodyRoundInput } from "./contract.js";
import { callValueEffects, isCallError, isHandleFormation, isLeastCall, isOpenCall, scalarArgument } from "./calls.js";
import type { NativeContentWrite, ReturnedOperand, SelectedCall } from "./calls.js";
import type { StaticCalleeCells } from "./static-calls.js";
import { bodyFrontier, inlineSlotOf, isFieldInitialization, readSlot, rootSlot } from "./places.js";
import type { StorageSlots, StringSlot } from "./places.js";
import type { HeldProjections } from "./projection-effects.js";
import { referenceTransferKind } from "./projection-effects.js";
import type { ProjectedFields, ProjectedState, RetentionEdge } from "./projected-fields.js";
import { assignHeld, driveHeld, forgetHeld, forgetWrites, formHeld, joinDrives, returnHeld, sameDrives } from "./drive-holdings.js";
import type { DriveHoldings } from "./drive-holdings.js";
import { receivedInputs, returnedReceiverPlace } from "./formed-fields.js";
import type { FormedInputs } from "./created-results.js";
import { arrayDestination, cleanupTarget, selectedCallAt } from "./storage.js";
import type { ReachedSuspension } from "./suspension.js";
import { appliedOrigins, appliedRetentionValue, disjointAllocations, hasValueOrigins, isOriginFreeProduct, joinOrigins, presentOrigins, staticValueKind, unknownValueOrigins, valueKind, visitValueSubjects } from "./values.js";
import type { OpenCallTransport, ResultOrigins } from "./open-calls.js";
import { callbackCompletionImage, noCallBoundary } from "./open-calls.js";
import type { AdmitOrigins, ValueOrigins } from "./values.js";
import type { CompletionImage, ReadCallBoundary } from "./created-results.js";
import type { CreatedCompletion, CreatedReturn, CreatedReturns, ImmutableCompletion, ReadImmutableCompletion, ReceiveHandles } from "./created-results.js";
import { bindReceivedEffects, completionImage, receivedImage } from "./created-results.js";

export interface CurrentValues {
  readonly origins: readonly OriginsId[];
  readonly contents: ReadonlySet<number>;
  readonly projected?: ProjectedState;
  readonly drives?: NonNullable<DriveHoldings>;
  readonly completion?: MirCompletionState<OriginsId>;
}
export type ValueState = CurrentValues | null;

export type ArrayOrigins = ReadonlyMap<BlockId, OriginsId> | null;
export type ReadCodeValue = (statement: Extract<MirStatement, { readonly kind: "assign" }>, block: BlockId, position: number) => OriginsId | DataflowStop;

export interface PreparedReferenceOrigins {
  readonly arrayStages: ArrayOrigins;
  readonly formedHandles: ReadonlyMap<BlockId, { readonly origins: OriginsId; readonly bound: BoundProducerId; readonly inputs: FormedInputs | null }> | null;
  readonly driveExposures?: ReadonlySet<LocalId> | null;
  readonly immutableOperations: ReadonlyMap<BlockId, OriginsId> | null;
  readonly returns: CreatedReturns | null;
  readonly heldPath?: MapHeldPath;
  readonly storedValue?: ReadStoredValue;
  readonly unwinds?: ReadonlyMap<BlockId, CreatedCompletion<"unwind">>;
  readonly suspensions?: ReadonlyMap<BlockId, ReachedSuspension>;
  readonly nativeContentWrites?: ReadonlyMap<BlockId, ReadonlyMap<LocalId, NativeContentWrite>>;
}

type Call = Extract<MirTerminator, { readonly kind: "call" }>;
type MapHeldPath = (call: Call, summary: Summary, root: IncomingValue, path: ProjectionPathId) => ProjectionPathId | DataflowStop;
export type ReadStoredValue = (call: Call, application: AppliedSummary, value: AppliedProducerValue,
  returned: CreatedReturn | null, thrown: CreatedCompletion<"unwind"> | null, boundary: ReadCallBoundary) => BoundProducerId | DataflowStop;

export function appliedStoredOrigins(deps: BodyRoundDeps, call: Call, application: AppliedSummary, value: AppliedOriginsValue,
  values: ValueOrigins, admit: AdmitOrigins, boundary: ReadCallBoundary, stored: ReadStoredValue | undefined,
  returned: CreatedReturn | null, thrown: CreatedCompletion<"unwind"> | null): OriginsId | DataflowStop {
  if (value.callee.length === 0 || stored === undefined) return appliedOrigins(deps, values, value, admit, boundary, null);
  const keep = chargeResultEntries(deps.account, 1);
  if (keep !== null) return keep;
  return appliedOrigins(deps, values, value, admit, boundary, producer => stored(call, application, producer, returned, thrown, boundary));
}

export function applyHeldExit(deps: BodyRoundDeps, operation: Call, application: AppliedSummary, exit: "return" | "unwind",
  state: ProjectedState, projected: ProjectedFields, arena: RelationalArena, locals: readonly OriginsId[],
  captures: readonly CallCaptureTransport[], pathOf: MapHeldPath, values: ValueOrigins, admit: AdmitOrigins, boundary: ReadCallBoundary,
  storedValue: (value: AppliedProducerValue) => BoundProducerId | DataflowStop):
  DataflowResult<ProjectedState> {
  if (state === null) return { kind: "complete", value: state };
  const { account } = deps;
  const summary = application.source;
  const writes = exit === "return" ? application.contentsOnReturn : application.contentsOnUnwind;
  for (const write of writes) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    if (write.target.kind !== "held-projection") continue;
    const { id, role } = write.target.cell;
    const root = role.kind === "projected" && role.anchor.kind === "held"
      ? summary.arena.boundProducers[role.anchor.producer] : undefined;
    const incoming = root === undefined ? undefined : summary.arena.producers[root.producer];
    if (role.kind !== "projected" || incoming?.kind !== "parameter" && incoming?.kind !== "receiver" && incoming?.kind !== "capture"
      || incoming.path !== null) return bodyFrontier("A finite field exit retains its actual direct incoming reference.");
    let place: PlaceId | null;
    const saved = incoming.kind === "receiver" && operation.callee.kind === "indirect" ? operation.callee.operand : null;
    if (incoming.kind === "parameter") {
      const operand = scalarArgument(deps, operation, incoming.index);
      if (operand.kind !== "complete") return operand;
      place = operand.value.kind === "place" ? operand.value.place : null;
    } else if (incoming.kind === "capture") place = captures[incoming.index]?.place ?? null;
    else {
      const receiver = saved ?? operation.receiver;
      place = receiver?.kind === "place" ? receiver.place : null;
    }
    const path = pathOf(operation, summary, incoming, role.path);
    if (typeof path !== "number") return path;
    const origins = appliedOrigins(deps, values, write.value, admit, boundary, storedValue);
    if (typeof origins !== "number") return origins;
    const retained = chargeResultEntries(account, 1);
    if (retained !== null) return retained;
    const keepsEntry = (): boolean | DataflowStop => {
      const original = exit === "return" ? summary.contentsOnReturn : summary.contentsOnUnwind;
      for (const row of original) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        if (row.target !== id) continue;
        const contents = summary.arena.origins[row.value];
        if (contents === undefined) return bodyFrontier("A finite field exit retains its actual relative contents.");
        for (const subject of contents.producers) {
          const link = chargeWork(account, 2);
          if (link !== null) return link;
          const producer = summary.arena.producers[summary.arena.boundProducers[subject]?.producer ?? -1];
          if (producer?.kind === incoming.kind && producer.path === role.path
            && (incoming.kind === "receiver" || "index" in producer && producer.index === incoming.index)) return true;
        }
        return false;
      }
      return bodyFrontier("A finite field exit retains its original write.");
    };
    const updated = projected.applyHeld(state, place, saved === null ? null : "callable-receiver", path, origins, arena, application.at.point,
      { kind: "application", summary: summary.key, cell: id },
      (first, second) => joinOrigins(deps, values, first, second, admit),
      (first, second) => disjointAllocations(deps, arena,
        saved === null ? locals[first] : arena.contexts[application.context]?.receiver ?? undefined, locals[second]), keepsEntry);
    if (updated.kind !== "complete") return updated;
    state = updated.value;
  }
  return { kind: "complete", value: state };
}

function withValues(state: ValueState | undefined, origins: readonly OriginsId[], contents: ReadonlySet<number>,
  projected = state?.projected, drives: DriveHoldings = state?.drives ?? null): CurrentValues {
  const completion = state?.completion;
  return { origins, contents, ...(completion === undefined ? {} : { completion }),
    ...(projected === undefined ? {} : { projected }), ...(drives === null ? {} : { drives }) };
}

function withCompletion(state: CurrentValues, completion: MirCompletionState<OriginsId>): CurrentValues {
  if (completion.active !== null || completion.carried !== null) return { ...state, completion };
  if (state.completion === undefined) return state;
  const { origins, contents, projected, drives } = state;
  return withValues(null, origins, contents, projected, drives);
}

function sameCompletion(account: BodyRoundDeps["account"], first: MirCompletionState<OriginsId> | undefined,
  second: MirCompletionState<OriginsId> | undefined): boolean {
  if (first === second) return true;
  if (first?.carried !== second?.carried) return false;
  for (let left = first?.active ?? null, right = second?.active ?? null; left !== right; left = left.outer, right = right.outer) {
    if (chargeWork(account, 1) !== null) return true;
    if (left === null || right === null || left.entry !== right.entry || left.continuation !== right.continuation || left.failure !== right.failure)
      return false;
  }
  return true;
}

function joinCompletion(deps: BodyRoundDeps, values: ValueOrigins, admit: AdmitOrigins, first: MirCompletionState<OriginsId> | undefined,
  second: MirCompletionState<OriginsId> | undefined): DataflowResult<MirCompletionState<OriginsId>> {
  const { account } = deps;
  if (first === undefined && second !== undefined) return { kind: "complete", value: second };
  if (second === undefined && first !== undefined) return { kind: "complete", value: first };
  if (first === undefined || second === undefined) return bodyFrontier("A completion join requires at least one actual carried state.");
  const left = first, right = second;
  if (left === right) return { kind: "complete", value: left };
  const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
  if (setup !== null) return setup;
  const joinValue = (before: OriginsId | null, after: OriginsId | null): OriginsId | null | DataflowStop =>
    before === null ? after : after === null ? before : joinOrigins(deps, values, before, after, admit);
  const carried = joinValue(left.carried, right.carried);
  if (carried !== null && typeof carried !== "number") return carried;
  const frames: { readonly entry: BlockId; readonly continuation: BlockId; readonly failure: OriginsId | null }[] = [];
  let previous = left.active, next = right.active;
  while (previous !== next) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    if (previous === null || next === null || previous.entry !== next.entry || previous.continuation !== next.continuation)
      return { kind: "complete", value: { active: null, carried } };
    const failure = joinValue(previous.failure, next.failure);
    if (failure !== null && typeof failure !== "number") return failure;
    const retained = chargeResultEntries(account, 2);
    if (retained !== null) return retained;
    frames.push({ entry: previous.entry, continuation: previous.continuation, failure });
    previous = previous.outer;
    next = next.outer;
  }
  let active: MirPendingCompletion<OriginsId> | null = previous;
  for (let position = frames.length - 1; position >= 0; position -= 1) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    const frame = requirePresent(frames[position], { owner: "analyses/body", query: null, origin: null, message: "A completion join retains every admitted frame." });
    active = { ...frame, outer: active };
  }
  return { kind: "complete", value: { active, carried } };
}

function currentContent(deps: BodyRoundDeps, state: ReadonlySet<number>, local: number,
  written: boolean): DataflowResult<ReadonlySet<number>> {
  const read = chargeWork(deps.account, 1);
  if (read !== null) return read;
  if (state.has(local) === written) return { kind: "complete", value: state };
  const copy = chargeWork(deps.account, state.size + 1) ?? chargeResultEntries(deps.account, state.size + 2);
  if (copy !== null) return copy;
  const next = new Set(state);
  if (written) next.add(local); else next.delete(local);
  return { kind: "complete", value: next };
}

export function mergeContents(deps: BodyRoundDeps, state: ReadonlySet<number>, locals: Iterable<number>,
  destination: number | null): DataflowResult<ReadonlySet<number>> {
  const setup = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 2);
  if (setup !== null) return setup;
  let next: Set<number> | null = null;
  const add = (local: number): DataflowStop | null => {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    if ((next ?? state).has(local)) return null;
    if (next === null) {
      const copy = chargeWork(deps.account, state.size) ?? chargeResultEntries(deps.account, state.size + 1);
      if (copy !== null) return copy;
      next = new Set(state);
    }
    const growth = chargeResultEntries(deps.account, 1);
    if (growth !== null) return growth;
    next.add(local);
    return null;
  };
  if (destination !== null) {
    const written = add(destination);
    if (written !== null) return written;
  }
  for (const local of locals) {
    const written = add(local);
    if (written !== null) return written;
  }
  return { kind: "complete", value: next ?? state };
}

export function applyExitContents(deps: BodyRoundDeps,
  operation: Extract<MirTerminator, { readonly kind: "call" }>, application: AppliedSummary, cellSlots: readonly number[],
  kind: "return" | "unwind", state: ValueState | undefined, values: ValueOrigins, admit: AdmitOrigins,
  destination: { readonly local: number; readonly tracked: boolean } | null, readBoundary: ReadCallBoundary,
  created: CompletionImage, caller: RelationalArena | null, readStored: ReadStoredValue | undefined,
  returned: CreatedReturn | null, thrown: CreatedCompletion<"unwind"> | null): DataflowResult<CurrentValues> {
  const setup = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 2);
  if (setup !== null) return setup;
  const origins = requirePresent(state?.origins, { owner: "analyses/body", query: null, origin: operation.origin,
    message: "An applied exit retains its actual solved pre-call value state." });
  const previousContents = requirePresent(state?.contents, { owner: "analyses/body", query: null, origin: operation.origin,
    message: "An applied exit retains its actual solved pre-call content state." });
  const applied = kind === "return" ? application.contentsOnReturn : application.contentsOnUnwind;
  const targets = new Map<number, boolean>();
  let weak = 0;
  let drives = state?.drives ?? null;
  let next: OriginsId[] | null = null;
  const current = (local: number): OriginsId => requirePresent((next ?? origins)[local], {
    owner: "analyses/body", query: null, origin: operation.origin, message: "An applied cell content retains its actual executing local.",
  });
  const store = (local: number, previous: OriginsId, value: OriginsId): DataflowStop | null => {
    if (drives !== null) {
      const cleared = forgetHeld(deps.account, drives, local);
      if (cleared.kind !== "complete") return cleared;
      drives = cleared.value;
    }
    if (previous === value) return null;
    if (next === null) {
      const copy = chargeWork(deps.account, origins.length) ?? chargeResultEntries(deps.account, origins.length + 1);
      if (copy !== null) return copy;
      next = [...origins];
    }
    next[local] = value;
    return null;
  };
  for (let index = 0; index < applied.length; index += 1) {
    const read = chargeWork(deps.account, 3);
    if (read !== null) return read;
    const row = requirePresent(applied[index], { owner: "analyses/body", query: null, origin: operation.origin,
      message: "An applied finite content retains its actual value." });
    if (row.target.kind === "held-projection") continue;
    const { targets: choices, same } = row.target;
    let offered: OriginsId | undefined;
    for (let position = 0; position < choices.length; position += 1) {
      const admitted = chargeWork(deps.account, 1);
      if (admitted !== null) return admitted;
      const target = requirePresent(choices[position], { owner: "analyses/body", query: null, origin: operation.origin,
        message: "An applied finite content retains each actual possible target." });
      const callerLocal = cellSlots[target.cell];
      if (callerLocal === undefined && same === target && created !== null && caller !== null) {
        const paid = chargeWork(deps.account, 1);
        if (paid !== null) return paid;
        const binding = caller.cells[target.cell];
        if (binding?.role.kind === "projected" && binding.role.anchor.kind === "held"
          && binding.role.anchor.producer === created
          && binding.occurrence.kind === "projected"
          && binding.occurrence.point.block === application.at.point.block && binding.occurrence.point.statement === null) continue;
      }
      const local = requirePresent(callerLocal, { owner: "analyses/body", query: null, origin: operation.origin,
        message: "An applied finite content retains its actual caller slot." });
      if (offered === undefined) {
        const value = appliedStoredOrigins(deps, operation, application, row.value, values, admit, readBoundary, readStored, returned, thrown);
        if (typeof value !== "number") return value;
        offered = value;
      }
      const known = targets.get(local);
      const previous = current(local);
      const content = known === undefined ? offered : joinOrigins(deps, values, previous, offered, admit);
      if (typeof content !== "number") return content;
      const stored = store(local, previous, content);
      if (stored !== null) return stored;
      const exact = same === target;
      if (known === undefined) {
        const growth = chargeResultEntries(deps.account, 1);
        if (growth !== null) return growth;
        targets.set(local, exact);
        if (!exact) weak += 1;
      } else if (!known && exact) {
        targets.set(local, true);
        weak -= 1;
      }
    }
  }
  if (weak !== 0) for (const [local, exact] of targets) {
    const work = chargeWork(deps.account, 1);
    if (work !== null) return work;
    if (exact) continue;
    const original = requirePresent(origins[local], { owner: "analyses/body", query: null, origin: operation.origin,
      message: "A may-target retains its actual pre-call content." });
    const previous = current(local);
    const value = joinOrigins(deps, values, previous, original, admit);
    if (typeof value !== "number") return value;
    const stored = store(local, previous, value);
    if (stored !== null) return stored;
  }
  if (destination !== null) {
    const value = appliedOrigins(deps, values, kind === "return" ? application.result : application.thrown, admit, readBoundary, created);
    if (typeof value !== "number") return value;
    const admitted = chargeWork(deps.account, 1);
    if (admitted !== null) return admitted;
    const stored = store(destination.local, current(destination.local), value);
    if (stored !== null) return stored;
  }
  const contents = mergeContents(deps, previousContents, targets.keys(), destination?.tracked === true ? destination.local : null);
  if (contents.kind !== "complete") return contents;
  const output = chargeResultEntries(deps.account, 1);
  if (output !== null) return output;
  return { kind: "complete", value: withValues(state, next ?? origins, contents.value, state?.projected, drives) };
}

export function collectExitContents(deps: BodyRoundDeps, origins: readonly OriginsId[], entry: readonly OriginsId[], contents: ReadonlySet<number>, cells: readonly number[],
  boundaryCount: number, output: Map<number, OriginsId>, values: ValueOrigins, admit: AdmitOrigins): DataflowStop | null {
  const prior = accountFailure(deps.account);
  if (prior !== null) return prior;
  for (let cell = 0; cell < boundaryCount; cell += 1) {
    const read = chargeWork(deps.account, 4);
    if (read !== null) return read;
    const local = requirePresent(cells[cell], { owner: "analyses/body", query: null, origin: null,
      message: "A finite exit retains the actual local of every owned cell." });
    const initial = requirePresent(entry[local], { owner: "analyses/body", query: null, origin: null,
      message: "A finite exit retains the actual entry value of its cell." });
    const symbol = requirePresent(values.rows[initial], { owner: "analyses/body", query: null, origin: null,
      message: "An entry value retains its actual Origins relation." });
    if (!contents.has(local) && symbol.producers.length === 0) continue;
    const current = requirePresent(origins[local], { owner: "analyses/body", query: null, origin: null,
      message: "A finite exit retains the actual current value of its cell." });
    const previous = output.get(cell);
    const value = previous === undefined ? current : joinOrigins(deps, values, previous, current, admit);
    if (typeof value !== "number") return value;
    const growth = chargeResultEntries(deps.account, previous === undefined ? 1 : 0);
    if (growth !== null) return growth;
    output.set(cell, value);
  }
  return null;
}

export function removeUnchangedContents(deps: BodyRoundDeps, output: Map<number, OriginsId>, cells: readonly number[],
  entry: readonly OriginsId[], values: ValueOrigins): DataflowStop | null {
  const prior = accountFailure(deps.account);
  if (prior !== null) return prior;
  for (const [cell, value] of output) {
    const read = chargeWork(deps.account, 3);
    if (read !== null) return read;
    const local = requirePresent(cells[cell], { owner: "analyses/body", query: null, origin: null,
      message: "A finite content retains its actual owning local." });
    const initial = requirePresent(entry[local], { owner: "analyses/body", query: null, origin: null,
      message: "A finite content retains its real entry value." });
    if (value !== initial) continue;
    const symbol = requirePresent(values.rows[initial], { owner: "analyses/body", query: null, origin: null,
      message: "An unchanged finite content retains its real entry symbol." });
    if (symbol.producers.length !== 0) output.delete(cell);
  }
  return null;
}
export type ReferenceRead = (place: PlaceId, state: readonly OriginsId[], projected: ProjectedState, text: StringSlot | null) => OriginsId | DataflowStop;

export function operandOrigins(input: BodyRoundInput, constants: readonly OriginsId[], state: readonly OriginsId[], operand: MirOperand,
  slots: StorageSlots, fields: HeldProjections | null, reference: ReferenceRead | null, projected: ProjectedState): OriginsId | DataflowStop {
  let origins: OriginsId | undefined;
  if (operand.kind === "place") {
    const projection = fields?.places.get(operand.place);
    if (projection !== undefined) {
      if (projection.value === "write-only") return bodyFrontier("A write-only field place cannot supply a value operand.");
      if (projection.value === "reference" || projection.value === "reference-optional" || typeof projection.value === "object")
        return reference === null ? bodyFrontier("A reference read requires its actual projected reader.")
          : reference(operand.place, state, projected, typeof projection.value === "object" ? projection.value : null);
      return originsId(projection.value === "scalar-optional" || projection.value === "absence" ? 1 : 0);
    }
    if (fields?.refined?.has(operand.place) === true)
      return reference === null ? bodyFrontier("A checked field requires its actual saved reference reader.") : reference(operand.place, state, projected, null);
    const base = input.mir.places[operand.place]?.base;
    if (base?.kind === "checked" && base.projection.kind === "refined") return originsId(0);
    const slot = readSlot(input.mir, operand.place, slots);
    if (typeof slot !== "number" && slot.kind === "string")
      return reference === null ? bodyFrontier("An immutable slot read has its selected native place.") : reference(operand.place, state, projected, slot);
    origins = typeof slot === "number" ? state[slot] : originsId(slot.kind === "absence" ? 1 : 0);
  } else {
    origins = constants[operand.constant];
  }
  return requirePresent(origins,
    { owner: "analyses/body", query: null, origin: null, message: "An executing operand retains its actual value-flow Origins." });
}

export function transferValue(deps: BodyRoundDeps, input: BodyRoundInput, constants: readonly OriginsId[],
  initial: readonly OriginsId[], state: readonly OriginsId[], statement: MirStatement, arrays: ArrayOrigins,
  slots: StorageSlots, fields: HeldProjections | null, reference: ReferenceRead | null, projected: ProjectedState,
  codeValue: ReadCodeValue, block: BlockId, position: number, values: ValueOrigins, admit: AdmitOrigins):
  { readonly kind: "complete"; readonly value: readonly OriginsId[]; readonly copied?: MirOperand } | DataflowStop {
  const prior = accountFailure(deps.account);
  if (prior !== null) return prior;
  const step = chargeWork(deps.account, 1);
  if (step !== null) return step;
  const inline = statement.kind === "assign" ? inlineSlotOf(slots, statement.place) : null;
  if (statement.kind === "initialize-property" || statement.kind === "array-element" || statement.kind === "array-range"
    || statement.kind === "assign" && (fields?.places.has(statement.place) === true || inline !== null && inline.kind !== "string"))
    return { kind: "complete", value: state };
  if (inline?.kind === "string" && statement.kind === "assign") {
    if (statement.value.kind !== "use") return bodyFrontier("A string slot stores its already evaluated operand.");
    const prior = requirePresent(state[inline.root], { owner: "analyses/body", query: null, origin: statement.origin,
      message: "A by-value slot update has its enclosing product contents." });
    const incoming = operandOrigins(input, constants, state, statement.value.operand, slots, fields, reference, projected);
    if (typeof incoming !== "number") return incoming;
    const present = presentOrigins(deps, values, incoming, admit);
    if (typeof present !== "number") return present;
    const held = joinOrigins(deps, values, prior, present, admit);
    if (typeof held !== "number") return held;
    if (held === prior) return { kind: "complete", value: state };
    const copy = chargeWork(deps.account, state.length) ?? chargeResultEntries(deps.account, state.length);
    if (copy !== null) return copy;
    const next = [...state];
    next[inline.root] = held;
    return { kind: "complete", value: next };
  }
  const work = chargeWork(deps.account, state.length) ?? chargeResultEntries(deps.account, state.length);
  if (work !== null) return work;
  const next = [...state];
  if (statement.kind === "assign") {
    const local = rootSlot(input.mir, statement.place, slots);
    const optionals = fields?.optionalValues;
    if (optionals != null) {
      const base = input.mir.places[statement.place]?.base;
      const optional = base?.kind === "local" ? optionals.get(base.local) : undefined;
      if (optional !== undefined) {
        if (optional.statement !== statement) return bodyFrontier("An optional temporary must keep its actual selected materialization.");
        const operand = optional.operand;
        const origins = operandOrigins(input, constants, state, operand, slots, fields, reference, projected);
        if (typeof origins !== "number") return origins;
        next[local] = origins;
        return { kind: "complete", value: next, copied: operand };
      }
    }
    if (statement.value.kind === "closure") {
      const selected = codeValue(statement, block, position);
      if (typeof selected !== "number") return selected;
      next[local] = selected;
      return { kind: "complete", value: next };
    }
    let operand = statement.value.kind === "use" ? statement.value.operand : null;
    if (statement.value.kind !== "use") {
      const storage = requirePresent(input.mir.places[statement.place], { owner: "analyses/body", query: null, origin: statement.origin,
        message: "An executing assignment retains its selected place storage." });
      const value = statement.value;
      if (value.kind === "convert") {
        const view = referenceTransferKind(value, storage.storage);
        if (view !== null && view !== "optional-injection") {
          if (view !== "native-sum") {
            const admitted = chargeWork(deps.account, view === "callable" ? 2 : 1);
            if (admitted !== null) return admitted;
          }
          const operand = value.operand;
          if (view === "nominal-reference-view" && (operand.kind !== "place" || deps.nativeFacts.nominalReferenceView !== "preserve-reference"))
            return bodyFrontier("A nominal reference view requires its actual selected reference operand.");
          if ((view === "callable" || view === "readonly") && operand.kind !== "place")
            return bodyFrontier("A callable view requires its actual selected operand and compatible result storage.");
          const origins = operandOrigins(input, constants, state, operand, slots, fields, reference, projected);
          if (typeof origins !== "number") return origins;
          if (value.operation.decision.operation.kind === "native-sum-projection") {
            const read = chargeWork(deps.account, 1);
            if (read !== null) return read;
            const result = deps.typeOf(storage.storage);
            const prior = accountFailure(deps.account);
            if (prior !== null) return prior;
            const narrowed = result.kind === "optional" ? origins : presentOrigins(deps, values, origins, admit);
            if (typeof narrowed !== "number") return narrowed;
            next[local] = narrowed;
          } else next[local] = origins;
          return { kind: "complete", value: next, copied: operand };
        }
      }
      const kind = valueKind(deps, storage.storage);
      const stopped = accountFailure(deps.account);
      if (stopped !== null) return stopped;
      if (statement.value.kind === "aggregate") {
        const aggregate = statement.value.aggregate;
        if (aggregate.kind !== "tuple" || kind !== "native-aggregate" && !isOriginFreeProduct(kind))
          return bodyFrontier("A constructed product requires its selected native storage.");
        if (kind === "native-aggregate") {
          let contents = originsId(0);
          for (let index = 0; index < aggregate.elements.length; index += 1) {
            const entry = chargeWork(deps.account, 1);
            if (entry !== null) return entry;
            const element = aggregate.elements[index];
            if (element === undefined) return bodyFrontier("A constructed tuple requires its evaluated element.");
            const origins = operandOrigins(input, constants, state, element, slots, fields, reference, projected);
            if (typeof origins !== "number") return origins;
            if (origins === originsId(0)) continue;
            const row = chargeWork(deps.account, 1);
            if (row !== null) return row;
            const type = element.kind === "place" ? input.mir.places[element.place]?.storage : input.mir.constants[element.constant]?.type;
            if (type === undefined) return bodyFrontier("A constructed tuple requires its evaluated operand storage.");
            const elementKind = valueKind(deps, type);
            const stop = accountFailure(deps.account);
            if (stop !== null) return stop;
            if (elementKind === null) return bodyFrontier("A constructed tuple requires its selected element holding.");
            if (elementKind === "primitive-optional" || !hasValueOrigins(elementKind)) continue;
            const held = presentOrigins(deps, values, origins, admit);
            if (typeof held !== "number") return held;
            const joined = joinOrigins(deps, values, contents, held, admit);
            if (typeof joined !== "number") return joined;
            contents = joined;
          }
          next[local] = contents;
          return { kind: "complete", value: next };
        }
      }
      if (kind === "callable") return bodyFrontier("A constructed callable value requires its actual creator and Origins producer.");
      if (kind === "primitive-sum" || kind === "reference-sum")
        return bodyFrontier("A native sum requires its actual selected payload producer.");
      if (kind === "reference" || kind === "array-reference") {
        const value = statement.value;
        if (value.kind === "unary" && (kind === "array-reference" && value.operation.decision.operation.kind === "property-key-view"
          || kind === "reference" && value.operation.decision.operation.kind === "runtime-category")
          && value.operation.decision.result === storage.storage && storage.base.kind === "local"
          && input.mir.locals[storage.base.local]?.role.kind === "temporary") {
          next[local] = originsId(0);
          return { kind: "complete", value: next };
        }
        if (kind !== "reference" || value.kind !== "convert" || value.to !== storage.storage
          || value.operation.decision.kind !== "selected" || value.operation.decision.execution.kind !== "pure")
          return bodyFrontier("BodyAnalysis requires the actual selected reference operation value producer.");
        const identity = value.operation.decision.operation;
        if (identity.kind !== "conversion" || identity.to !== storage.storage || identity.embedding.kind !== "conversion"
          || identity.embedding.conversion !== "literal-fit" || identity.embedding.check.kind !== "none")
          return bodyFrontier("BodyAnalysis requires the actual selected reference operation value producer.");
        const sourceWork = chargeWork(deps.account, 1);
        if (sourceWork !== null) return sourceWork;
        const source = deps.typeOf(identity.from);
        const sourceStop = accountFailure(deps.account);
        if (sourceStop !== null) return sourceStop;
        if (source.kind !== "literal" || source.value.kind !== "string")
          return bodyFrontier("A native string fit retains its actual immutable literal value.");
        operand = value.operand;
      }
      if (kind === "primitive-optional" || kind === "reference-optional") {
        const value = statement.value;
        if (value.kind !== "convert" || value.operation.decision.kind !== "selected"
          || value.operation.decision.execution.kind !== "pure" || value.operation.decision.operation.kind !== "conversion")
          return bodyFrontier("BodyAnalysis requires the actual selected optional value conversion.");
        const operation = value.operation.decision.operation;
        const conversion = operation.embedding;
        if (value.to !== storage.storage || conversion.kind !== "conversion" || conversion.check.kind !== "none"
          || conversion.conversion !== "absence" && conversion.conversion !== "optional-injection"
            && (kind !== "primitive-optional" || conversion.conversion !== "optional-integer-literal" && conversion.conversion !== "numeric"))
          return bodyFrontier("BodyAnalysis requires the actual selected absent or present optional conversion.");
        if (conversion.conversion === "numeric") {
          const beforeSource = chargeWork(deps.account, 1);
          if (beforeSource !== null) return beforeSource;
          const source = deps.typeOf(operation.from);
          const stop = accountFailure(deps.account);
          if (stop !== null) return stop;
          if (source.kind !== "optional" && source.kind !== "primitive")
            return bodyFrontier("A numeric conversion into optional storage preserves its actual operand's presence.");
        }
        operand = value.operand;
      }
    }
    const origins = operand !== null ? operandOrigins(input, constants, state, operand, slots, fields, reference, projected)
      : requirePresent(initial[local], { owner: "analyses/body", query: null, origin: statement.origin,
        message: "A selected pure scalar operation retains its storage disposition." });
    if (typeof origins !== "number") return origins;
    next[local] = origins;
    if (operand !== null) return { kind: "complete", value: next, copied: operand };
  } else if (statement.kind === "array-finish") {
    const produced = requirePresent(arrays?.get(statement.start), { owner: "analyses/body", query: null, origin: statement.origin,
      message: "A completed native array retains the actual allocation producer." });
    next[rootSlot(input.mir, arrayDestination(input.mir, statement.start), slots)] = produced;
  } else next[statement.local] = requirePresent(initial[statement.local], { owner: "analyses/body", query: null,
    origin: statement.origin, message: "A storage reset retains the local's uninitialized value disposition." });
  return { kind: "complete", value: next };
}

export function valueProblem(deps: BodyRoundDeps, input: BodyRoundInput, arena: RelationalArena,
  values: ValueOrigins, constants: readonly OriginsId[], initial: readonly OriginsId[], boundary: CurrentValues,
  reachable: readonly boolean[], admit: AdmitOrigins,
  captures: ReadonlyMap<BlockId, readonly CallCaptureTransport[]>, tracked: ReadonlySet<number>, calls: ReadonlyMap<BlockId, SelectedCall> | null,
  transport: OpenCallTransport | null, prepared: PreparedReferenceOrigins | null, immutable: ReadImmutableCompletion, receive: ReceiveHandles, project: ReadAppliedValue<ProjectedState>,
  codeValue: ReadCodeValue,
  slots: StorageSlots = null, staticCallees: StaticCalleeCells | null = null, cellSlots: readonly number[] = [], fields: HeldProjections | null = null,
  objectValues: ReadonlyMap<LocalId, "reference" | "reference-optional"> | null = null, reference: ReferenceRead | null = null,
  referenceAllocations: ReadonlyMap<BlockId, OriginsId> | null = null, projected: ProjectedFields | null = null,
  openResult: ResultOrigins | null = null): ForwardProblem<ValueState> {
  const { account } = deps;
  const join = (before: OriginsId, after: OriginsId) => joinOrigins(deps, values, before, after, admit);
  const visitSubjects = (value: OriginsId, visit: (subject: BoundProducerId) => DataflowStop | null): DataflowStop | null =>
    visitValueSubjects(deps, values.rows, value, visit);
  const opaque = (state: CurrentValues, boundary: OpenBoundaryId, nativeWrites: ReadonlyMap<number, NativeContentWrite> | null): DataflowResult<CurrentValues> => {
    let present: OriginsId | null = null;
    let optional: OriginsId | null = null;
    const openContents = (includesAbsence: boolean): OriginsId | DataflowStop => {
      const previous = includesAbsence ? optional : present;
      if (previous !== null) return previous;
      const retained = unknownValueOrigins(deps, values, boundary, includesAbsence, admit);
      if (typeof retained === "number") {
        if (includesAbsence) optional = retained;
        else present = retained;
      }
      return retained;
    };
    const widen = (storage: TyId, previous: OriginsId, referenceMayBeAbsent = false): OriginsId | DataflowStop => {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const term = deps.typeOf(storage);
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
      const value = openContents(referenceMayBeAbsent || term?.kind === "optional");
      return typeof value === "number" ? join(previous, value) : value;
    };
    const changed = projected?.invalidate(state.projected ?? null, openContents, join, (path, previous) => {
      const read = chargeWork(account, 2);
      if (read !== null) return read;
      const row = arena.projections[path];
      if (row?.id !== path || row.projection.kind !== "field") return bodyFrontier("An affected field retains its actual projection.");
      const { read: input, write } = row.projection.member.decision;
      const storage = write ?? input;
      if (storage === null) return bodyFrontier("An affected field retains its actual storage type.");
      return widen(storage, previous);
    });
    if (changed !== undefined && changed.kind !== "complete") return changed;
    let origins: OriginsId[] | null = null;
    let exposedCells: number[] | null = null;
    const expose = (local: number): DataflowStop | null => {
      const keep = chargeResultEntries(account, exposedCells === null ? 2 : 1);
      if (keep !== null) return keep;
      (exposedCells ??= []).push(local);
      return null;
    };
    const widenLocal = (local: number, storage: TyId, previous: OriginsId, referenceMayBeAbsent = false): DataflowStop | null => {
      const value = widen(storage, previous, referenceMayBeAbsent);
      if (typeof value !== "number") return value;
      if (value === previous) return null;
      if (origins === null) {
        const copy = chargeWork(account, state.origins.length) ?? chargeResultEntries(account, state.origins.length + 1);
        if (copy !== null) return copy;
        origins = [...state.origins];
      }
      origins[local] = value;
      return null;
    };
    for (let index = 0; index < cellSlots.length; index += 1) {
      const read = chargeWork(account, 2);
      if (read !== null) return read;
      const local = cellSlots[index];
      const cell = arena.cells[index];
      if (local === undefined || cell?.id !== index) return bodyFrontier("An affected cell retains its actual storage and contents.");
      if (cell.role.kind !== "static" && cell.role.kind !== "capture") continue;
      if (nativeWrites !== null && cell.role.kind === "capture") {
        const paid = chargeWork(account, 1);
        if (paid !== null) return paid;
        if (nativeWrites.has(local)) continue;
      }
      const marked = expose(local);
      if (marked !== null) return marked;
      let storage: TyId;
      if (cell.role.kind === "static") {
        const admission = chargeWork(account, 3);
        if (admission !== null) return admission;
        const source = cell.occurrence;
        if (source.kind !== "declared" || source.at.kind !== "node")
          return bodyFrontier("An affected static cell retains its actual declared occurrence.");
        const type = deps.staticTypeOf(source.at.node);
        const stopped = accountFailure(account);
        if (stopped !== null) return stopped;
        if (type === null) return bodyFrontier("An affected static cell retains its selected storage type.");
        storage = type;
      } else storage = requirePresent(input.mir.locals[local], {
        owner: "analyses/body", query: null, origin: null, message: "An affected capture retains its actual local.",
      }).storage;
      const previous = state.origins[local];
      if (previous === undefined) return bodyFrontier("An affected cell retains its actual contents.");
      const kind = cell.role.kind === "static" ? staticValueKind(deps, storage) : valueKind(deps, storage);
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
      if (kind === "primitive" || kind === "absence" || isOriginFreeProduct(kind)) continue;
      const opened = widenLocal(local, storage, previous, cell.role.kind === "static"
        && (kind === "reference" || kind === "reference-optional"));
      if (opened !== null) return opened;
    }
    if (nativeWrites !== null) for (const [local, effect] of nativeWrites) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const storage = input.mir.locals[local]?.storage;
      const previous = state.origins[local];
      if (storage === undefined || previous === undefined) return bodyFrontier("An opaque native local write retains its actual local contents.");
      const opened = expose(local) ?? widenLocal(local, storage, previous, effect === "native-reference-write");
      if (opened !== null) return opened;
    }
    const contents = exposedCells === null ? null : mergeContents(deps, state.contents, exposedCells, null);
    if (contents !== null && contents.kind !== "complete") return contents;
    const drives = state.drives === undefined || exposedCells === null ? null : forgetWrites(account, state.drives, exposedCells);
    if (drives !== null && drives.kind !== "complete") return drives;
    const held = changed === undefined ? state.projected : changed.value;
    if (origins === null && held === state.projected && (contents === null || contents.value === state.contents)
      && (drives === null || drives.value === state.drives)) return { kind: "complete", value: state };
    const retained = chargeResultEntries(account, 1);
    return retained ?? { kind: "complete", value: withValues(state, origins ?? state.origins, contents?.value ?? state.contents,
      held, drives === null ? state.drives ?? null : drives.value) };
  };
  const keepFields = (state: CurrentValues, fields: ProjectedState): DataflowResult<CurrentValues> => {
    if (fields === (state.projected ?? null)) return { kind: "complete", value: state };
    const retained = chargeResultEntries(deps.account, 1);
    return retained ?? { kind: "complete", value: withValues(state, state.origins, state.contents, fields) };
  };
  const retainFields = (state: CurrentValues, application: AppliedSummary, rows: readonly AppliedFieldRetention[] | null,
    createdReturn: CreatedReturn | null, createdUnwind: CreatedCompletion<"unwind"> | null): DataflowResult<CurrentValues> => {
    if (projected === null || state.projected == null || rows === null) return { kind: "complete", value: state };
    const setup = chargeResultEntries(account, 1);
    if (setup !== null) return setup;
    const edges: RetentionEdge[] = [];
    for (const row of rows) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const value = appliedRetentionValue(deps, values, application, row.value, createdReturn, createdUnwind, admit);
      if (value === null) continue;
      if (typeof value !== "number") return value;
      const retained = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (retained !== null) return retained;
      const root = requirePresent(values.rows[row.root], { owner: "analyses/body", query: null, origin: null,
        message: "An applied retention keeps the exact reaching value of its caller root." });
      edges.push({ root: row.root, value, unknownRoot: root.kind === "open" });
    }
    const changed = projected.retain(state.projected, state.origins, visitSubjects, edges, join);
    return changed.kind === "complete" ? keepFields(state, changed.value) : changed;
  };
  const exposeCall = (state: CurrentValues, operation: Extract<MirTerminator, { readonly kind: "call" }>): DataflowResult<CurrentValues> => {
    const exposed = projected?.expose(state.projected ?? null, state.origins, visitSubjects, include => {
      const receiver = operation.receiver;
      if (receiver?.kind === "place") {
        const stopped = include(receiver.place);
        if (stopped !== null) return stopped;
      }
      for (const argument of operation.arguments) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        if (argument.kind !== "value" || argument.operand.kind !== "place") continue;
        const stopped = include(argument.operand.place);
        if (stopped !== null) return stopped;
      }
      if (operation.callee.kind === "body") for (const capture of operation.callee.captures) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const stopped = include(capture.place);
        if (stopped !== null) return stopped;
      }
      return null;
    });
    return exposed === undefined ? { kind: "complete", value: state }
      : exposed.kind !== "complete" ? exposed : keepFields(state, exposed.value);
  };
  const transferAmbient = (state: CurrentValues, operation: Extract<MirTerminator, { readonly kind: "call" }>,
    summary: Summary, readBoundary: ReadCallBoundary, nativeWrites: ReadonlyMap<LocalId, NativeContentWrite> | null): DataflowResult<CurrentValues> => {
    for (const source of summary.arena.boundaries) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (source.kind !== "opaque-invocation") continue;
      const exposed = exposeCall(state, operation);
      if (exposed.kind !== "complete") return exposed;
      const retained = chargeResultEntries(account, 2);
      if (retained !== null) return retained;
      const boundary = readBoundary({ owner: { kind: "summary", key: summary.key }, boundary: source.id });
      if (typeof boundary !== "number") return boundary;
      return opaque(exposed.value, boundary, nativeWrites);
    }
    return { kind: "complete", value: state };
  };
  const saveReceiver = (state: ProjectedState, destination: PlaceId, place: PlaceId): DataflowResult<ProjectedState> => {
    if (projected === null) return { kind: "complete", value: state };
    const retain = chargeResultEntries(account, 3);
    return retain ?? projected.form(state, destination, new Map([["callable-receiver", { subject: "callable-receiver", place }]]));
  };
  const afterReturn = (state: CurrentValues, operation: Extract<MirTerminator, { readonly kind: "call" }>, block: BlockId, summary: Summary,
    created: CreatedReturn | null, resultProducer: CompletionImage, application: AppliedSummary | null,
    boundary: ReadCallBoundary, entered: DriveHoldings,
    returnedInputs: readonly ReturnedOperand[] | null, completed: ImmutableCompletion | null): DataflowResult<CurrentValues> => {
    const destination = operation.destination;
    if (destination === null) return { kind: "complete", value: state };
    const fieldResult = (source: PlaceId | null): DataflowResult<ProjectedState> => {
      if (projected === null) return { kind: "complete", value: state.projected ?? null };
      if (source !== null) return projected.transfer(state.projected ?? null, source, destination, false);
      if (completed !== null && completed.boundCallables !== 0 && state.projected != null && !isFieldInitialization(input.mir, destination)) {
        let result: ProjectedState = null;
        let sampled = false;
        for (const identity of completed.origins) {
          const read = chargeWork(account, 2);
          if (read !== null) return read;
          const bound = summary.arena.boundProducers[identity];
          const value = bound === undefined ? undefined : summary.arena.producers[bound.producer];
          const receiver = value !== undefined && "callableReceiver" in value
            ? returnedReceiverPlace(deps, operation, summary, value.callableReceiver) : null;
          if (receiver !== null && receiver.kind !== "complete") return receiver;
          const fields = receiver?.value == null ? projected.rebind(state.projected, destination, null)
            : saveReceiver(state.projected, destination, receiver.value);
          if (fields.kind !== "complete") return fields;
          if (!sampled) result = fields.value;
          else {
            const combined: DataflowResult<ProjectedState> = projected.join(account, result, fields.value, join);
            if (combined.kind !== "complete") return combined;
            result = combined.value;
          }
          sampled = true;
        }
        return { kind: "complete", value: result };
      }
      let selected: "empty" | null = null;
      if (created?.presentCreated === true && objectValues !== null) {
        const work = chargeWork(deps.account, 2);
        if (work !== null) return work;
        const base = input.mir.places[destination]?.base;
        if (base?.kind === "local" && objectValues.has(base.local)) selected = "empty";
      }
      const bound = projected.rebind(state.projected ?? null, destination, selected);
      if (bound.kind !== "complete") return bound;
      if (created !== null && application !== null && (created.projected !== null
        || !isFieldInitialization(input.mir, destination) && created.presentCreated && application.completionValues.length !== 0))
        return projected.apply(bound.value, destination, created, application, arena, "return",
          value => appliedStoredOrigins(deps, operation, application, value, values, admit, boundary, prepared?.storedValue,
            created, prepared?.unwinds?.get(block) ?? null));
      return projected.initialize(bound.value, operation, block, summary,
        () => application === null ? originsId(0) : appliedOrigins(deps, values, application.result, admit, boundary, resultProducer));
    };
    if (returnedInputs === null) {
      const fields = fieldResult(null);
      return fields.kind === "complete" ? keepFields(state, fields.value) : fields;
    }
    let joinedFields: ProjectedState = null;
    let joinedDrives: DriveHoldings = null;
    for (let index = 0; index < returnedInputs.length; index++) {
      const read = chargeWork(deps.account, 1);
      if (read !== null) return read;
      const source = returnedInputs[index];
      if (source === undefined) return bodyFrontier("A normal return retains each actual input alternative.");
      const fresh = source !== null && "producer" in source;
      const held = !fresh && state.drives === undefined && prepared?.driveExposures === undefined ? null
        : fresh ? formHeld(deps.account, input.mir, prepared?.driveExposures ?? null, state.drives ?? null, destination, source.producer)
        : returnHeld(deps.account, input.mir, prepared?.driveExposures ?? null, state.drives ?? null,
          destination, entered, source, arena, typeof resultProducer === "number" ? resultProducer : null);
      if (held !== null && held.kind !== "complete") return held;
      const fields = fresh && projected !== null ? projected.form(state.projected ?? null, destination, source.inputs)
        : fieldResult(fresh ? null : source?.place ?? null);
      if (fields.kind !== "complete") return fields;
      if (index === 0) {
        joinedFields = fields.value;
        joinedDrives = held?.value ?? null;
      } else {
        const joined: DataflowResult<ProjectedState> | undefined = projected?.join(deps.account, joinedFields, fields.value,
          (before, after) => joinOrigins(deps, values, before, after, admit));
        if (joined !== undefined && joined.kind !== "complete") return joined;
        joinedFields = joined?.value ?? null;
        const drives = joinDrives(deps.account, joinedDrives, held?.value ?? null, state.origins, state.origins, arena);
        if (drives.kind !== "complete") return drives;
        joinedDrives = drives.value;
      }
    }
    if (joinedDrives === (state.drives ?? null)) return keepFields(state, joinedFields);
    const keep = chargeResultEntries(deps.account, 1);
    return keep ?? { kind: "complete", value: withValues(state, state.origins, state.contents, joinedFields, joinedDrives) };
  };
  return {
    direction: "forward", boundary,
    lattice: {
      bottom: null, overflow: null, isOverflow: () => false, stateBound: initial.length + 1,
      equals: (left, right, account) => {
        if (accountFailure(account) !== null) return true;
        if (left === right) return true;
        if (left === null || right === null) return false;
        for (let local = 0; local < left.origins.length; local += 1) {
          if (chargeWork(account, 1) !== null) return true;
          if (left.origins[local] !== right.origins[local]) return false;
        }
        if (left.contents.size !== right.contents.size) return false;
        for (const local of left.contents) {
          if (chargeWork(account, 1) !== null) return true;
          if (!right.contents.has(local)) return false;
        }
        return (projected === null || projected.equal(account, left.projected ?? null, right.projected ?? null))
          && sameDrives(account, left.drives ?? null, right.drives ?? null)
          && sameCompletion(account, left.completion, right.completion);
      },
      join: (left, right, account) => {
        if (accountFailure(account) !== null) return left;
        if (left === null) return right;
        if (right === null || left === right) return left;
        if (chargeWork(account, left.origins.length) !== null || chargeResultEntries(account, left.origins.length + 1) !== null) return left;
        const next: OriginsId[] = [];
        for (let local = 0; local < left.origins.length; local += 1) {
          const joined = joinOrigins(deps, values, requirePresent(left.origins[local], { owner: "analyses/body", query: null, origin: null,
            message: "A value join retains every actual local." }), requirePresent(right.origins[local], { owner: "analyses/body", query: null,
            origin: null, message: "A value join retains every actual local." }), admit);
          if (typeof joined !== "number") return left;
          next.push(joined);
        }
        const contents = mergeContents(deps, left.contents, right.contents, null);
        if (contents.kind !== "complete") return left;
        const fields = projected?.join(account, left.projected ?? null, right.projected ?? null,
          (before, after) => joinOrigins(deps, values, before, after, admit));
        if (fields !== undefined && fields.kind !== "complete") return left;
        const drives = left.drives === undefined && right.drives === undefined ? null
          : joinDrives(account, left.drives ?? null, right.drives ?? null, left.origins, right.origins, arena);
        if (drives !== null && drives.kind !== "complete") return left;
        const joined = withValues(null, next, contents.value, fields?.value, drives?.value ?? null);
        if (left.completion === undefined && right.completion === undefined) return joined;
        const completion = joinCompletion(deps, values, admit, left.completion, right.completion);
        return completion.kind === "complete" ? withCompletion(joined, completion.value) : left;
      },
    },
    statement: (statement, state, _account, block, position) => {
      if (state === null) return state;
      const held = state.projected ?? null;
      const next = transferValue(deps, input, constants, initial, state.origins, statement, prepared?.arrayStages ?? null, slots, fields, reference, held,
        codeValue, block, position, values, admit);
      if (next.kind !== "complete") return state;
      const admission = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
      if (admission !== null) return state;
      const local = statement.kind === "assign" ? fields?.places.has(statement.place) === true || inlineSlotOf(slots, statement.place) !== null
        ? null : rootSlot(input.mir, statement.place, slots)
        : statement.kind === "storage-live" || statement.kind === "storage-dead" ? statement.local : null;
      const changed = local !== null && tracked.has(local) ? currentContent(deps, state.contents, local, statement.kind === "assign") : null;
      if (changed !== null && changed.kind !== "complete") return state;
      const projection = projected?.statement(held, statement, block, position,
        operand => operandOrigins(input, constants, state.origins, operand, slots, fields, reference, held),
        (before, after) => joinOrigins(deps, values, before, after, admit),
        (first, second) => disjointAllocations(deps, arena, state.origins[first], state.origins[second]), state.origins,
        transport === null ? null : visitSubjects);
      if (projection !== undefined && projection.kind !== "complete") return state;
      let drives = state.drives ?? null;
      if (drives !== null) {
        const moved = statement.kind === "assign" ? assignHeld(deps.account, input.mir, prepared?.driveExposures ?? null,
          drives, statement.place, next.copied ?? null)
          : local !== null ? forgetHeld(deps.account, drives, local) : statement.kind === "array-finish"
            ? forgetHeld(deps.account, drives, rootSlot(input.mir, arrayDestination(input.mir, statement.start), slots)) : null;
        if (moved !== null && moved.kind !== "complete") return state;
        if (moved !== null) drives = moved.value;
      }
      return withValues(state, next.value, changed === null ? state.contents : changed.value, projection?.value, drives);
    },
    terminator: (terminator, state, account, block, resumed) => {
      if (state === null) return [];
      const work = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (work !== null) return [];
      const outgoing: { readonly target: typeof block; readonly state: ValueState }[] = [];
      const operations = terminator.kind === "invoke" || terminator.kind === "interpolate" && terminator.destination !== null ? prepared?.immutableOperations : null;
      if (operations != null && chargeWork(account, 1) !== null) return outgoing;
      const immutableOrigin = operations?.get(block);
      const retainEdge = (target: typeof block, values: CurrentValues): boolean => {
        if (!reachable[target]) return true;
        if (chargeResultEntries(account, 1) !== null) return false;
        outgoing.push({ target, state: values });
        return true;
      };
      const edge = (target: typeof block, values: CurrentValues): boolean =>
        chargeWork(account, 1) === null && retainEdge(target, values);
      const carry = (target: BlockId, origins: OriginsId, incoming: CurrentValues): boolean => {
        if (chargeWork(account, 1) !== null || chargeResultEntries(account, 2) !== null) return false;
        if (incoming.completion?.carried != null) return bodyFrontier("An unwind cannot overwrite an in-flight failure.");
        return edge(target, withCompletion(incoming, { active: incoming.completion?.active ?? null, carried: origins }));
      };
      const failure = (unwind: MirUnwind, from: CurrentValues, payload: () => OriginsId | DataflowStop,
        source: PlaceId | "carried" | null = null): boolean => {
        if (unwind.kind === "carry") {
          const origins = payload();
          if (typeof origins !== "number") return false;
          const projection = projected?.transfer(from.projected ?? null, source, "carried", source === "carried");
          if (projection === undefined) return carry(unwind.target, origins, from);
          if (projection.kind !== "complete") return false;
          const bound = keepFields(from, projection.value);
          return bound.kind === "complete" && carry(unwind.target, origins, bound.value);
        }
        if (unwind.kind !== "handler") return true;
        const { exception, target } = unwind;
        if (exception === null) {
          if (source !== "carried" || projected === null) return edge(target, from);
          const projection = projected.transfer(from.projected ?? null, source, null, true);
          if (projection.kind !== "complete") return false;
          const bound = keepFields(from, projection.value);
          return bound.kind === "complete" && edge(target, bound.value);
        }
        if (chargeWork(account, from.origins.length + 1) !== null
          || chargeResultEntries(account, from.origins.length + 2) !== null) return false;
        const local = rootSlot(input.mir, exception, slots);
        const written = [...from.origins];
        const origins = payload();
        if (typeof origins !== "number") return false;
        written[local] = origins;
        const contents = tracked.has(local) ? currentContent(deps, from.contents, local, true) : null;
        const projection = source === null ? projected?.rebind(from.projected ?? null, exception, null)
          : projected?.transfer(from.projected ?? null, source, exception, source === "carried");
        const drives = from.drives === undefined ? null : forgetHeld(account, from.drives, local);
        return (contents === null || contents.kind === "complete")
          && (projection === undefined || projection.kind === "complete")
          && (drives === null || drives.kind === "complete")
          && edge(target, withValues(from, written, contents?.value ?? from.contents, projection?.value, drives?.value ?? null));
      };
      if (terminator.kind === "cleanup-enter" || terminator.kind === "cleanup-resume" || terminator.kind === "cleanup-discard") {
        if (chargeWork(account, 1) !== null || chargeResultEntries(account, terminator.kind === "cleanup-enter" ? 3 : 2) !== null) return outgoing;
        const moved = transferMirCompletion(terminator, state.completion ?? { active: null, carried: null });
        if (moved.kind !== "next" || cleanupTarget(terminator, resumed) !== moved.target)
          return bodyFrontier("A value transfer must retain its exact qualified cleanup continuation.");
        const retained = state.projected ?? null;
        const payload = terminator.kind === "cleanup-enter" ? state.completion?.carried : state.completion?.active?.failure;
        if (projected === null || retained === null || payload == null)
          edge(moved.target, withCompletion(state, moved.state));
        else {
          if (chargeWork(account, 1) !== null) return outgoing;
          const frame = `cleanup:${terminator.entry}` satisfies Parameters<ProjectedFields["transfer"]>[1];
          const projection = terminator.kind === "cleanup-enter" ? projected.transfer(retained, "carried", frame, true)
            : projected.transfer(retained, frame, terminator.kind === "cleanup-resume" ? "carried" : null, true);
          if (projection.kind !== "complete") return outgoing;
          const bound = keepFields(state, projection.value);
          if (bound.kind === "complete") edge(moved.target, withCompletion(bound.value, moved.state));
        }
      } else if (terminator.kind === "goto") edge(terminator.target, state);
      else if (terminator.kind === "allocate-reference" || (terminator.kind === "invoke" || terminator.kind === "interpolate") && immutableOrigin !== undefined) {
        if (chargeWork(account, state.origins.length + 1) !== null || chargeResultEntries(account, state.origins.length + 2) !== null)
          return outgoing;
        const destination = terminator.destination;
        if (destination === null) return bodyFrontier("A reference-producing operation must retain its actual normal destination.");
        const local = rootSlot(input.mir, destination, slots);
        const origins = requirePresent(terminator.kind === "allocate-reference" ? referenceAllocations?.get(block) : immutableOrigin,
          { owner: "analyses/body", query: null, origin: terminator.origin, message: "A normal value edge retains its qualified producing operation." });
        const written = [...state.origins];
        written[local] = origins;
        const contents = tracked.has(local) ? currentContent(deps, state.contents, local, true) : null;
        if (contents !== null && contents.kind !== "complete") return outgoing;
        const formation = terminator.kind === "invoke" ? terminator.operation.decision.operation : null;
        const receiver = state.projected != null && formation?.kind === "closure-allocate" && formation.binding === "receiver"
          && terminator.kind === "invoke" ? terminator.operands[0] : null;
        const projection = receiver?.kind === "place" ? saveReceiver(state.projected ?? null, destination, receiver.place)
          : projected?.rebind(state.projected ?? null, destination, terminator.kind === "allocate-reference" && terminator.formation === "class" ? "class" : null);
        if (projection !== undefined && projection.kind !== "complete") return outgoing;
        const drives = state.drives === undefined ? null : forgetHeld(account, state.drives, local);
        if (drives !== null && drives.kind !== "complete") return outgoing;
        if (edge(terminator.next, withValues(state, written, contents?.value ?? state.contents, projection?.value, drives?.value ?? null)))
          failure(terminator.unwind, state, () => originsId(0));
      }
      else if (terminator.kind === "array-start") {
        const local = rootSlot(input.mir, terminator.place, slots);
        let reset = state;
        const uninitialized = requirePresent(initial[local], { owner: "analyses/body", query: null, origin: terminator.origin,
          message: "A new array stage resets only its own unwritten storage." });
        const drives = state.drives === undefined ? null : forgetHeld(account, state.drives, local);
        if (drives !== null && drives.kind !== "complete") return outgoing;
        if (state.origins[local] !== uninitialized || drives !== null && drives.value !== state.drives) {
          if (chargeWork(account, state.origins.length) !== null || chargeResultEntries(account, state.origins.length + 2) !== null) return outgoing;
          const written = [...state.origins];
          written[local] = uninitialized;
          reset = withValues(state, written, state.contents, state.projected, drives?.value ?? null);
        }
        const payload = () => originsId(0);
        if (edge(terminator.next, reset) && failure(terminator.extentFailure, reset, payload))
          failure(terminator.allocationFailure, reset, payload);
      }
      else if (terminator.kind === "await" || terminator.kind === "yield" || terminator.kind === "delegate") {
        const site = prepared?.suspensions?.get(block);
        if (site?.term !== terminator) return bodyFrontier("A reached suspension transfers only its actual prepared channel values.");
        let incoming = state;
        if (state.drives !== undefined && terminator.kind !== "yield") {
          const started = driveHeld(account, input.mir, state.drives, terminator.kind === "await" ? terminator.operand : terminator.iterator);
          if (started.kind !== "complete") return outgoing;
          if (started.value !== state.drives) {
            if (chargeResultEntries(account, 1) !== null) return outgoing;
            incoming = withValues(state, state.origins, state.contents, state.projected, started.value);
          }
        }
        visitMirControlEdges(terminator, { kind: "edges", admit: () => chargeWork(account, 1),
          visit: (role, target, destination) => {
            const origins = role === "resume" ? site.resume : role === "suspension-return" ? site.returned : site.thrown;
            if (role === "carry") return carry(target, origins ?? bodyFrontier("A suspension unwind requires its actual thrown value."), incoming)
              ? null : accountFailure(account);
            if (destination === null) return retainEdge(target, incoming) ? null : accountFailure(account);
            if (origins === null) return bodyFrontier("A suspension edge cannot borrow another continuation's value.");
            const paid = chargeWork(account, state.origins.length + 1) ?? chargeResultEntries(account, state.origins.length + 2);
            if (paid !== null) return paid;
            const local = rootSlot(input.mir, destination, slots);
            const written = [...state.origins];
            written[local] = origins;
            const contents = tracked.has(local) ? currentContent(deps, state.contents, local, true) : null;
            if (contents !== null && contents.kind !== "complete") return contents;
            const fields = projected?.rebind(state.projected ?? null, destination, null);
            if (fields !== undefined && fields.kind !== "complete") return fields;
            const drives = incoming.drives === undefined ? null : forgetHeld(account, incoming.drives, local);
            if (drives !== null && drives.kind !== "complete") return drives;
            return retainEdge(target, withValues(incoming, written, contents?.value ?? state.contents, fields?.value, drives?.value ?? null)) ? null : accountFailure(account);
          } });
      }
      else if (terminator.kind === "indexed-test" || terminator.kind === "absence-test") {
        const carrier = terminator.kind === "absence-test" && fields !== null && terminator.operand.kind === "place"
          ? input.mir.places[terminator.operand.place]?.base : undefined;
        const optional = carrier?.kind === "local" && fields?.references.get(carrier.local) === "reference-optional" ? carrier.local : null;
        visitMirControlEdges(terminator, { kind: "targets", admit: () => chargeWork(account, 1),
          visit: target => {
            if (optional === null || terminator.kind !== "absence-test" || terminator.absent === terminator.present)
              return retainEdge(target, state) ? null : accountFailure(account);
            const read = chargeWork(account, 2);
            if (read !== null) return read;
            const original = requirePresent(state.origins[optional], { owner: "analyses/body", query: null, origin: terminator.origin,
              message: "A tested optional receiver retains the origins of its actual saved cell." });
            const row = requirePresent(values.rows[original], { owner: "analyses/body", query: null, origin: terminator.origin,
              message: "A tested optional receiver retains its actual Origins row." });
            const absent = target === terminator.absent;
            if (row.kind === "complete" && (absent ? !row.includesAbsence : row.producers.length === 0)) return null;
            const narrowed = absent ? originsId(1) : presentOrigins(deps, values, original, admit);
            if (typeof narrowed !== "number") return narrowed;
            if (narrowed === original) return retainEdge(target, state) ? null : accountFailure(account);
            const retained = chargeWork(account, state.origins.length) ?? chargeResultEntries(account, state.origins.length + 2);
            if (retained !== null) return retained;
            const origins = [...state.origins];
            origins[optional] = narrowed;
            return retainEdge(target, withValues(state, origins, state.contents)) ? null : accountFailure(account);
          } });
      }
      else if (terminator.kind === "invoke" || terminator.kind === "interpolate" || terminator.kind === "check" || terminator.kind === "throw" || terminator.kind === "unwind-propagate") {
        if (terminator.kind === "invoke" || terminator.kind === "interpolate" || terminator.kind === "check") {
          let next = state;
          let normal = true;
          if (terminator.kind === "check" && fields?.refined != null) {
            if (chargeWork(account, 1) !== null) return outgoing;
            const saved = fields.refined.get(terminator.place);
            if (saved !== undefined) {
              const origin = state.origins[saved];
              const known = origin === undefined ? undefined : arena.origins[origin];
              normal = known?.kind !== "complete" || !known.includesAbsence || known.producers.length !== 0;
            }
          }
          if (state.drives !== undefined && terminator.kind === "invoke" && terminator.destination !== null) {
            const moved = assignHeld(account, input.mir, prepared?.driveExposures ?? null, state.drives, terminator.destination, null);
            if (moved.kind !== "complete") return outgoing;
            if (moved.value !== state.drives) {
              if (chargeResultEntries(account, 1) !== null) return outgoing;
              next = withValues(state, state.origins, state.contents, state.projected, moved.value);
            }
          }
          if (normal && !edge(terminator.next, next)) return outgoing;
        }
        const propagating = terminator.kind === "unwind-propagate";
        const payload = () => terminator.kind === "throw"
          ? operandOrigins(input, constants, state.origins, terminator.operand, slots, fields, reference, state.projected ?? null)
          : propagating ? state.completion?.carried ?? bodyFrontier("A propagated unwind has its actual carried origins.") : originsId(0);
        const from = propagating ? withCompletion(state, { active: state.completion?.active ?? null, carried: null }) : state;
        const selected = propagating ? "carried" : terminator.kind === "throw" && terminator.operand.kind === "place" ? terminator.operand.place : null;
        failure(terminator.unwind, from, payload, selected);
      }
      else if (terminator.kind === "switch") {
        for (const target of terminator.targets) if (!edge(target.target, state)) return outgoing;
        edge(terminator.otherwise, state);
      } else if (terminator.kind === "call") {
        if (chargeWork(account, 1) !== null) return outgoing;
        const selected = selectedCallAt(calls, block);
        if (isLeastCall(selected)) return outgoing;
        if (isCallError(selected)) return bodyFrontier("A solved value call retains its already-completed semantic answer.");
        const writeImmediate = (from: CurrentValues, result: OriginsId, formed: BoundProducerId | null, inputs: FormedInputs | null): CurrentValues | null => {
          if (terminator.destination === null) return from;
          if (chargeWork(account, from.origins.length + 1) !== null
            || chargeResultEntries(account, from.origins.length + 2) !== null) return null;
          const local = rootSlot(input.mir, terminator.destination, slots);
          const written = [...from.origins];
          written[local] = result;
          const drives = formed !== null && prepared?.driveExposures !== undefined ? formHeld(account, input.mir, prepared.driveExposures,
            from.drives ?? null, terminator.destination, formed) : from.drives === undefined ? null : forgetHeld(account, from.drives, local);
          if (drives !== null && drives.kind !== "complete") return null;
          const held = prepared?.driveExposures === undefined ? undefined : projected?.form(from.projected ?? null, terminator.destination, inputs);
          if (held !== undefined && held.kind !== "complete") return null;
          return withValues(from, written, from.contents, held === undefined ? from.projected : held.value, drives?.value ?? null);
        };
        if (isHandleFormation(selected)) {
          if (chargeWork(account, 1) !== null) return outgoing;
          const held = prepared?.formedHandles?.get(block);
          if (held === undefined && terminator.destination !== null || selected.call !== terminator)
            return bodyFrontier("A reached creator requires its actual bound handle origin.");
          const next = held === undefined ? state : writeImmediate(state, held.origins,
            selected.activation === "when-first-driven" ? held.bound : null, held.inputs);
          if (next !== null && edge(terminator.next, next)) failure(terminator.unwind, state, () => originsId(0));
          return outgoing;
        }
        if (isOpenCall(selected)) {
          if (transport === null || openResult === null)
            return bodyFrontier("A callable-value invocation retains its actual open boundary producer.");
          const result = transport.value(terminator, block, () => {
            if (terminator.destination === null) return "scalar";
            const type = selected.kind === "value-call" ? selected.signature.result : selected.result;
            if (type === null) return bodyFrontier("A property setter has no result location.");
            let kind = valueKind(deps, type);
            const stopped = accountFailure(account);
            if (stopped !== null) return stopped;
            if (kind === null && objectValues !== null) {
              const admitted = chargeWork(account, 2);
              if (admitted !== null) return admitted;
              const place = input.mir.places[terminator.destination];
              if (place?.base.kind !== "local" || place.storage !== type)
                return bodyFrontier("An open call result retains its actual selected destination.");
              kind = objectValues.get(place.base.local) ?? null;
            }
            if (kind === "primitive" || kind === "absence" || isOriginFreeProduct(kind)) return "scalar";
            if (kind === "reference" || kind === "array-reference" || kind === "callable") return "reference";
            if (kind === "reference-optional" || kind === "primitive-optional") return "optional";
            return bodyFrontier("An open call result needs its selected native holding and absence behavior.");
          }, originsId(0), openResult);
          if (result.kind !== "value") return outgoing;
          const before = exposeCall(state, terminator);
          if (before.kind !== "complete") return outgoing;
          const transferred = before.value.projected == null && tracked.size === 0 ? before : opaque(before.value, result.boundary, null);
          if (transferred.kind !== "complete") return outgoing;
          const next = writeImmediate(transferred.value, result.returned, null, null);
          if (next !== null && edge(terminator.next, next)) failure(terminator.unwind, transferred.value, () => result.thrown);
          return outgoing;
        }
        const unwind = selected.unwinds && (terminator.unwind.kind === "handler" || terminator.unwind.kind === "carry") ? terminator.unwind : null;
        if (!selected.returns && unwind === null) return outgoing;
        if (terminator.callee.kind === "construction" && terminator.destination !== null && chargeWork(account, 1) !== null) return outgoing;
        const destination = terminator.destination === null || terminator.callee.kind === "construction" && isFieldInitialization(input.mir, terminator.destination)
          ? null : rootSlot(input.mir, terminator.destination, slots);
        const createdReturn = prepared?.returns?.get(block) ?? null;
        const createdUnwind = prepared?.unwinds?.get(block) ?? null;
        const point = { block, statement: null };
        const boundCaptures = terminator.callee.kind !== "body" ? [] : requirePresent(captures.get(block), {
          owner: "analyses/body", query: null, origin: terminator.origin, message: "A selected body call retains its actual slot-location inventory." });
        const result = callValueEffects(deps, input, terminator, point, selected,
          arena, operand => operandOrigins(input, constants, state.origins, operand, slots, fields, reference, state.projected ?? null),
          state.origins, cellSlots, boundCaptures, staticCallees, objectValues, createdReturn, project, state.projected ?? null, createdUnwind, immutable,
          state.drives ?? null, receive, prepared?.driveExposures !== undefined, join);
        if (result.kind !== "complete") return outgoing;
        if (result.value.kind === "applied" && result.value.outcomes !== undefined) {
          const paid = chargeResultEntries(account, 1);
          if (paid !== null) return outgoing;
          const application = result.value.value;
          const stored = prepared?.storedValue;
          if (stored === undefined || transport === null) return bodyFrontier("A callback result retains its original call transport.");
          const bound = transport.bindExchanges(terminator, null, result.value.outcomes, arena,
            value => stored(terminator, application, value, createdReturn, createdUnwind, noCallBoundary), null);
          if (bound !== null) return outgoing;
        }
        const contentWrites = prepared?.nativeContentWrites;
        if (contentWrites !== undefined && chargeWork(account, 1) !== null) return outgoing;
        const nativeWrites = contentWrites?.get(block) ?? null;
        const ambient = (state.projected != null || tracked.size !== 0 || nativeWrites !== null) && selected.arena.boundaries.length !== 0;
        const boundary = ambient || result.value.kind === "applied"
          ? transport?.forCall(block, terminator, selected, null) ?? noCallBoundary : noCallBoundary;
        if (typeof boundary !== "function") return outgoing;
        const touched = ambient ? transferAmbient(state, terminator, selected, boundary, nativeWrites) : null;
        if (touched !== null && touched.kind !== "complete") return outgoing;
        const beforeResult = touched?.value ?? state;
        if (result.value.kind === "applied") {
          const application = result.value.value;
          const pathOf = prepared?.heldPath;
          const stored = prepared?.storedValue;
          const joins = terminator.callee.kind === "body" && terminator.callee.completion === "join";
          if (joins && stored === undefined) return bodyFrontier("A joined initializer requires its caller completion transport.");
          const joinRoom = joins ? chargeResultEntries(account, 1) : null;
          if (joinRoom !== null) return outgoing;
          const joined: CompletionImage = !joins || stored === undefined ? null
            : value => stored(terminator, application, value, createdReturn, createdUnwind, boundary);
          const heldAtExit = (exit: "return" | "unwind"): DataflowResult<ProjectedState> => projected === null || pathOf === undefined || stored === undefined
            ? { kind: "complete", value: beforeResult.projected ?? null }
            : applyHeldExit(deps, terminator, application, exit, beforeResult.projected ?? null, projected, arena, beforeResult.origins,
              boundCaptures, pathOf, values, admit, boundary, value => stored(terminator, application, value, createdReturn, createdUnwind, boundary));
          const returned = selected.returns && destination !== null ? chargeResultEntries(account, 1) : null;
          if (returned !== null) return outgoing;
          if (selected.returns) {
            if (result.value.received !== null) {
              const effects = bindReceivedEffects(deps, result.value.received, result.value.value, cellSlots,
                prepared?.driveExposures === undefined ? null : (handle, fields) => receivedInputs(deps, terminator, selected, handle, fields));
              if (effects !== null) return outgoing;
            }
            let resultProducer: CompletionImage = joined ?? createdReturn?.producer ?? null;
            let completed: ImmutableCompletion | null = null;
            if (resultProducer === null && result.value.received === null && terminator.destination !== null && result.value.value.result.callee.length !== 0) {
              const held = immutable(terminator, point, selected, "return");
              if (held.kind !== "complete") return outgoing;
              completed = held.value;
              resultProducer = completionImage(held.value, application, boundary);
            }
            let image = receivedImage(deps, result.value.received, result.value.value, resultProducer);
            if (result.value.outcomes !== undefined) {
              if (chargeResultEntries(account, 2) !== null) return outgoing;
              if (stored === undefined) return bodyFrontier("An applied callback needs its actual result transport.");
              image = callbackCompletionImage(deps, result.value.outcomes, image, value => stored(terminator, application, value, createdReturn, createdUnwind, boundary));
            }
            const held = heldAtExit("return");
            if (held.kind !== "complete") return outgoing;
            const applied = applyExitContents(deps, terminator, result.value.value, cellSlots, "return", beforeResult, values, admit,
              destination === null ? null : { local: destination, tracked: tracked.has(destination) }, boundary, image, arena, stored, createdReturn, createdUnwind);
            if (applied.kind !== "complete") return outgoing;
            const opened = keepFields(applied.value, held.value);
            if (opened.kind !== "complete") return outgoing;
            const returned = afterReturn(opened.value, terminator, block, selected, createdReturn, image, result.value.value,
              boundary, beforeResult.drives ?? null, result.value.returnedInputs, completed);
            if (returned.kind !== "complete") return outgoing;
            const retained = retainFields(returned.value, result.value.value, result.value.retainedFields, createdReturn, null);
            if (retained.kind !== "complete" || !edge(terminator.next, retained.value)) return outgoing;
          }
          if (unwind !== null) {
            const place = unwind.kind === "handler" ? unwind.exception : null;
            const descriptor = chargeResultEntries(account, place === null ? 0 : 1);
            if (descriptor !== null) return outgoing;
            const exception = place === null ? null : rootSlot(input.mir, place, slots);
            let thrownProducer: CompletionImage = joined ?? createdUnwind?.producer ?? null;
            if (thrownProducer === null && result.value.value.thrown.callee.length !== 0) {
              const held = immutable(terminator, point, selected, "unwind");
              if (held.kind !== "complete") return outgoing;
              thrownProducer = completionImage(held.value, application, boundary);
            }
            if (result.value.outcomes !== undefined) {
              if (chargeResultEntries(account, 2) !== null) return outgoing;
              if (stored === undefined) return bodyFrontier("An applied callback needs its actual unwind transport.");
              thrownProducer = callbackCompletionImage(deps, result.value.outcomes, thrownProducer, value => stored(terminator, application, value, createdReturn, createdUnwind, boundary));
            }
            const applied = applyExitContents(deps, terminator, result.value.value, cellSlots, "unwind", beforeResult, values, admit,
              exception === null ? null : { local: exception, tracked: tracked.has(exception) }, boundary, thrownProducer, arena, stored, createdReturn, createdUnwind);
            if (applied.kind !== "complete") return outgoing;
            const updated = heldAtExit("unwind");
            if (updated.kind !== "complete") return outgoing;
            const fields = updated.value;
            const held = unwind.kind === "carry" ? "carried" : place;
            let projection: DataflowResult<ProjectedState> | undefined;
            if (projected !== null && held !== null && createdUnwind !== null && (createdUnwind.projected !== null
              || createdUnwind.presentCreated && result.value.value.completionValues.length !== 0)) {
              const opened = projected.rebind(fields, held, createdUnwind.presentCreated ? "empty" : "unknown");
              if (opened.kind !== "complete") return outgoing;
              projection = projected.apply(opened.value, held, createdUnwind, result.value.value, arena, "unwind",
                value => appliedStoredOrigins(deps, terminator, application, value, values, admit, boundary, stored, createdReturn, createdUnwind));
            } else projection = place === null ? updated : projected?.rebind(fields, place, null);
            if (projection !== undefined && projection.kind !== "complete") return outgoing;
            const incoming = projection === undefined ? applied : keepFields(applied.value, projection.value);
            if (incoming.kind !== "complete") return outgoing;
            const retained = retainFields(incoming.value, result.value.value, result.value.retainedFields, null, createdUnwind);
            if (retained.kind !== "complete") return outgoing;
            if (unwind.kind === "carry") {
              const origins = appliedOrigins(deps, values, result.value.value.thrown, admit, boundary, thrownProducer);
              if (typeof origins === "number") carry(unwind.target, origins, retained.value);
            } else edge(unwind.target, retained.value);
          }
          return outgoing;
        }
        if (unwind !== null) {
          const locals = requirePresent(result.value.unwound ?? undefined, { owner: "analyses/body", query: null, origin: terminator.origin,
            message: "A primitive handled call retains its actual unwind contents." });
          const contents = mergeContents(deps, beforeResult.contents, locals, null);
          if (contents.kind !== "complete" || chargeResultEntries(account, 1) !== null) return outgoing;
          const drives = beforeResult.drives === undefined ? null : forgetWrites(account, beforeResult.drives, locals);
          if (drives !== null && drives.kind !== "complete") return outgoing;
          let remaining = drives?.value ?? null;
          if (remaining !== null && unwind.kind === "handler" && unwind.exception !== null) {
            const cleared = assignHeld(account, input.mir, prepared?.driveExposures ?? null, remaining, unwind.exception, null);
            if (cleared.kind !== "complete") return outgoing;
            remaining = cleared.value;
          }
          const incoming = withValues(beforeResult, beforeResult.origins, contents.value, beforeResult.projected, remaining);
          if (!(unwind.kind === "carry" ? carry(unwind.target, originsId(0), incoming) : edge(unwind.target, incoming))) return outgoing;
        }
        if (!selected.returns) return outgoing;
        let next = beforeResult;
        let writtenLocal: number | null = null;
        if (destination !== null) {
          if (chargeWork(account, beforeResult.origins.length + 1) !== null || chargeResultEntries(account, beforeResult.origins.length + 1) !== null) return outgoing;
          const produced = requirePresent(initial[destination], { owner: "analyses/body", query: null, origin: terminator.origin,
            message: "A primitive call retains its actual initial destination Origins." });
          const written = [...beforeResult.origins];
          written[destination] = produced;
          writtenLocal = tracked.has(destination) ? destination : null;
          const drives = beforeResult.drives === undefined ? null : forgetHeld(account, beforeResult.drives, destination);
          if (drives !== null && drives.kind !== "complete") return outgoing;
          next = withValues(beforeResult, written, beforeResult.contents, beforeResult.projected, drives?.value ?? null);
        }
        const contents = mergeContents(deps, next.contents, result.value.contents, writtenLocal);
        if (contents.kind !== "complete") return outgoing;
        if (chargeResultEntries(account, 1) !== null) return outgoing;
        const drives = next.drives === undefined ? null : forgetWrites(account, next.drives, result.value.contents);
        if (drives !== null && drives.kind !== "complete") return outgoing;
        next = withValues(next, next.origins, contents.value, next.projected, drives?.value ?? null);
        const returned = afterReturn(next, terminator, block, selected, null, null, null, noCallBoundary, null, null, null);
        if (returned.kind === "complete") edge(terminator.next, returned.value);
      }
      return outgoing;
    },
  };
}

export function solveValueOrigins(deps: BodyRoundDeps, input: BodyRoundInput, arena: RelationalArena,
  values: ValueOrigins, constants: readonly OriginsId[], initial: readonly OriginsId[], boundary: readonly OriginsId[],
  reachable: readonly boolean[], admit: AdmitOrigins,
  captures: ReadonlyMap<BlockId, readonly CallCaptureTransport[]>, cells: readonly number[], calls: ReadonlyMap<BlockId, SelectedCall> | null,
  slots: StorageSlots, staticCallees: StaticCalleeCells | null, fields: HeldProjections | null, objectValues: ReadonlyMap<LocalId, "reference" | "reference-optional"> | null,
  transport: OpenCallTransport | null, prepared: PreparedReferenceOrigins | null, immutable: ReadImmutableCompletion, receive: ReceiveHandles, reference: ReferenceRead | null,
  project: ReadAppliedValue<ProjectedState>, codeValue: ReadCodeValue,
  referenceAllocations: ReadonlyMap<BlockId, OriginsId> | null, projected: ProjectedFields | null,
  incomingFields: ProjectedState, openResult: ResultOrigins | null = null): DataflowResult<FlowSolution<ValueState>> {
  const work = chargeWork(deps.account, 1 + cells.length) ?? chargeResultEntries(deps.account, 4 + cells.length);
  if (work !== null) return work;
  const tracked = new Set(cells);
  const trackedReceiver = incomingFields === null ? null : chargeResultEntries(deps.account, 1);
  if (trackedReceiver !== null) return trackedReceiver;
  const problem = valueProblem(deps, input, arena, values, constants, initial, { origins: boundary, contents: new Set(),
    ...(incomingFields === null ? {} : { projected: incomingFields }) },
    reachable, admit, captures, tracked, calls, transport, prepared, immutable, receive, project, codeValue, slots, staticCallees, cells, fields, objectValues, reference,
    referenceAllocations, projected, openResult);
  return solve(input.mir, input.execution.provided, problem, deps.account);
}
