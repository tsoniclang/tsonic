import type { DataflowAccount, DataflowResult, DataflowStop, ForwardProblem, Lattice } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork, solve } from "../../dataflow/index.js";
import { requirePresent } from "../../diag/index.js";
import type { BlockId, LocalId, PlaceId } from "../../ids/contract.js";
import type { MirBody, MirOperand, MirStatement, MirTerminator, MirUnwind } from "../../ir-mir/contract.js";
import type { Summary } from "../../ir-facts/contract.js";
import { localOwnershipOfMir, mirInvocationFailureOf, visitMirControlEdges } from "../../ir-mir/index.js";
import type { BodyRoundDeps, BodyRoundInput, RoundCallRead } from "./contract.js";
import type { CallError, NativeContentWrite, ReadCallSource, SelectedCall } from "./calls.js";
import { callSummary, isCallError, isHandleFormation, isLeastCall, isOpenCall } from "./calls.js";
import { callExitAssigned } from "./initialization.js";
import type { StaticCalleeCells } from "./static-calls.js";
import { bodyFrontier, rootSlot } from "./places.js";
import type { StorageSlots } from "./places.js";
import { valueKind } from "./values.js";

interface CellTaint {
  readonly defaultCause: CallError;
  readonly exceptions: ReadonlyMap<number, CallError | null>;
}

export interface AssignedState {
  readonly written: ReadonlySet<number>;
  readonly taint: CellTaint | null;
}

export type Assigned = AssignedState | null;

export type StorageReach = Assigned | true;
export type AwaitAssignments = (block: BlockId, term: Extract<MirTerminator, { readonly kind: "await" }>,
  exit: "return" | "unwind", before: ReadonlySet<number>) => DataflowResult<ReadonlySet<number>>;

type StorageAssignment = { readonly kind: "assigned"; readonly entry: readonly Assigned[] }
  | { readonly kind: "reached"; readonly entry: readonly (true | null)[];
      readonly assign: (awaited: AwaitAssignments | null) => DataflowResult<readonly Assigned[]> };

export function arrayDestination(body: MirBody, start: BlockId): PlaceId {
  const terminator = body.blocks[start]?.terminator;
  if (terminator?.kind !== "array-start") return bodyFrontier("A completed array retains its actual verified start.");
  return terminator.place;
}

function arrayLocal(body: MirBody, place: PlaceId): LocalId {
  const base = body.places[place]?.base;
  if (base?.kind !== "local") return bodyFrontier("A staged array retains its verified temporary.");
  return base.local;
}

export type StorageLive = ReadonlySet<LocalId> | null;

export function storageLiveLattice(stateBound: number): Lattice<StorageLive> {
  return {
    bottom: null, overflow: null, stateBound, isOverflow: () => false,
    equals: (left, right, account) => {
      if (left === right) return true;
      if (left === null || right === null || left.size !== right.size) return false;
      for (const local of left) {
        if (chargeWork(account, 1) !== null) return true;
        if (!right.has(local)) return false;
      }
      return true;
    },
    join: (left, right, account) => {
      if (left === null) return right;
      if (right === null || left === right) return left;
      const admitted = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (admitted !== null) return left;
      const common = new Set<LocalId>();
      for (const local of left) {
        if (chargeWork(account, 1) !== null) return left;
        if (!right.has(local)) continue;
        if (chargeResultEntries(account, 1) !== null) return left;
        common.add(local);
      }
      return common;
    },
  };
}

export function solveStorageLive(input: Pick<BodyRoundInput, "execution" | "mir">, entries: readonly StorageReach[],
  account: DataflowAccount): DataflowResult<readonly StorageLive[]> {
  const admitted = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
  if (admitted !== null) return admitted;
  const problem: ForwardProblem<StorageLive> = {
    direction: "forward", boundary: new Set(), lattice: storageLiveLattice(input.mir.locals.length + 1),
    statement: (statement, state, borrowed) => {
      if (state === null || statement.kind === "assign" || statement.kind === "initialize-property" || statement.kind === "array-element" || statement.kind === "array-range") return state;
      const opens = statement.kind !== "storage-dead";
      const growth = chargeWork(borrowed, state.size + 1)
        ?? chargeResultEntries(borrowed, state.size + (opens ? 2 : 1));
      if (growth !== null) return state;
      const next = new Set(state);
      const local = statement.kind === "array-finish" ? arrayLocal(input.mir, arrayDestination(input.mir, statement.start)) : statement.local;
      if (opens) next.add(local);
      else next.delete(local);
      return next;
    },
    terminator: (terminator, state, borrowed, _block, resumed) => {
      if (state === null) return [];
      if (chargeWork(borrowed, 1) !== null || chargeResultEntries(borrowed, 1) !== null) return [];
      const outgoing: { readonly target: BlockId; readonly state: StorageLive }[] = [];
      const retainEdge = (target: BlockId, outgoingState: StorageLive = state): boolean => {
        if (entries[target] === null || entries[target] === undefined) return true;
        if (chargeResultEntries(borrowed, 1) !== null) return false;
        outgoing.push({ target, state: outgoingState });
        return true;
      };
      const edge = (target: BlockId, outgoingState: StorageLive = state): boolean =>
        chargeWork(borrowed, 1) === null && retainEdge(target, outgoingState);
      const cleanup = cleanupTarget(terminator, resumed);
      if (cleanup !== null) edge(cleanup);
      else if (terminator.kind === "goto") edge(terminator.target);
      else if (terminator.kind === "absence-test" || terminator.kind === "indexed-test" || terminator.kind === "await" || terminator.kind === "yield" || terminator.kind === "delegate") {
        visitMirControlEdges(terminator, { kind: "targets", admit: () => chargeWork(borrowed, 1),
          visit: target => retainEdge(target) ? null : accountFailure(borrowed) });
      }
      else if (terminator.kind === "array-start") {
        const local = arrayLocal(input.mir, terminator.place);
        let next = state;
        if (state.has(local)) {
          if (chargeWork(borrowed, state.size) !== null || chargeResultEntries(borrowed, state.size + 1) !== null) return [];
          const reset = new Set(state);
          reset.delete(local);
          next = reset;
        }
        if (!edge(terminator.next, next)) return outgoing;
        for (const unwind of [terminator.extentFailure, terminator.allocationFailure]) {
          if ((unwind.kind === "carry" || unwind.kind === "handler") && !edge(unwind.target, next)) return outgoing;
        }
      }
      else if (terminator.kind === "call" || terminator.kind === "invoke" || terminator.kind === "interpolate" || terminator.kind === "check" || terminator.kind === "allocate-reference") {
        if (!edge(terminator.next)) return outgoing;
        if (terminator.unwind.kind === "carry" || terminator.unwind.kind === "handler") edge(terminator.unwind.target);
      } else if (terminator.kind === "throw" || terminator.kind === "unwind-propagate") {
        if (terminator.unwind.kind === "carry" || terminator.unwind.kind === "handler") edge(terminator.unwind.target);
      }
      else if (terminator.kind === "switch") {
        for (let position = 0; position < terminator.targets.length; position += 1) {
          if (chargeWork(borrowed, 1) !== null) return outgoing;
          const target = requirePresent(terminator.targets[position], { owner: "analyses/body", query: null, origin: terminator.origin,
            message: "A verified storage-live switch retains every actual target." });
          if (!edge(target.target)) return outgoing;
        }
        edge(terminator.otherwise);
      } else terminatorOperands(terminator);
      return outgoing;
    },
  };
  const solution = solve(input.mir, input.execution.provided, problem, account);
  return solution.kind === "complete" ? { kind: "complete", value: solution.value.exit } : solution;
}

export function assignedEntry(entries: readonly Assigned[], block: BlockId): AssignedState {
  const entry = entries[block];
  if (entry === undefined || entry === null)
    return bodyFrontier("A reached block has its actual solved initialization entry.");
  return entry;
}

export function selectedCallAt(calls: ReadonlyMap<BlockId, SelectedCall> | null, block: BlockId): SelectedCall {
  return requirePresent(calls?.get(block), { owner: "analyses/body", query: null, origin: null,
    message: "A reached call retains its exact selected answer from initialization." });
}

export function statementOperands(statement: MirStatement): readonly MirOperand[] {
  if (statement.kind === "initialize-property" || statement.kind === "array-element") return [statement.operand];
  if (statement.kind !== "assign") return [];
  const value = statement.value;
  switch (value.kind) {
    case "address-of": return [];
    case "use": case "unary": case "convert": return [value.operand];
    case "binary": return [value.left, value.right];
    case "closure":
      if (value.captures.length === 0 && value.instance.bindings.kind === "parametric") return [];
      return bodyFrontier("BodyAnalysis needs the actual capture and backing producer for this closure formation.");
    case "aggregate":
      if (value.aggregate.kind === "tuple") return value.aggregate.elements;
      return bodyFrontier("BodyAnalysis needs the actual aggregate, capture or backing producer for this operation.");
    default: return bodyFrontier("BodyAnalysis needs the actual aggregate, capture or backing producer for this operation.");
  }
}

export function cleanupTarget(terminator: MirTerminator, resumed: BlockId | null): BlockId | null {
  switch (terminator.kind) {
    case "cleanup-enter": return terminator.entry;
    case "cleanup-discard": return terminator.target;
    case "cleanup-resume": return resumed ?? bodyFrontier("A cleanup has its actual qualified continuation.");
    default: return null;
  }
}

export function terminatorOperands(terminator: MirTerminator): readonly MirOperand[] {
  switch (terminator.kind) {
    case "yield": {
      const operand = terminator.operand;
      return operand === null ? [] : [operand];
    }
    case "await": return [terminator.operand];
    case "delegate": return [terminator.iterator];
    case "return": return terminator.value === null ? [] : [terminator.value];
    case "throw":
      if (terminator.unwind.kind !== "escape" && terminator.unwind.kind !== "handler" && terminator.unwind.kind !== "carry")
        return bodyFrontier("BodyAnalysis requires the actual selected handler or process-ending throw transport.");
      return [terminator.operand];
    case "absence-test": case "switch": return [terminator.operand];
    case "invoke": return terminator.operands;
    case "interpolate": return terminator.stage === "part" ? [terminator.operand] : [];
    case "array-start": return terminator.range === null ? [] : [terminator.range.operand];
    case "goto": case "unreachable": case "check": case "indexed-test": case "allocate-reference":
    case "cleanup-enter": case "cleanup-resume": case "cleanup-discard": case "unwind-propagate": return [];
    default: return bodyFrontier("BodyAnalysis needs the selected call, failure or suspension transport for this terminator.");
  }
}

export function transferAssigned(body: MirBody, statement: MirStatement, state: AssignedState,
  account: DataflowAccount, slots?: StorageSlots): AssignedState;
export function transferAssigned(body: MirBody, statement: MirStatement, state: Assigned,
  account: DataflowAccount, slots?: StorageSlots): Assigned;
export function transferAssigned(body: MirBody, statement: MirStatement, state: Assigned,
  account: DataflowAccount, slots: StorageSlots = null): Assigned {
  if (state === null || accountFailure(account) !== null) return state;
  if (statement.kind === "assign") return assignDestination(body, statement.place, state, account, slots, true);
  if (statement.kind === "array-finish") return assignDestination(body, arrayDestination(body, statement.start), state, account, slots, true);
  if (statement.kind === "initialize-property" || statement.kind === "array-element" || statement.kind === "array-range") return state;
  return resetAssigned(statement.local, state, account);
}

function resetAssigned(local: LocalId, state: AssignedState, account: DataflowAccount): AssignedState {
  if (chargeWork(account, 1 + state.written.size) !== null || chargeResultEntries(account, state.written.size + 2) !== null) return state;
  const written = new Set(state.written);
  written.delete(local);
  return { written, taint: state.taint };
}

function assignDestination(body: MirBody, place: PlaceId, state: AssignedState, account: DataflowAccount,
  slots: StorageSlots, clearsTaint: boolean): AssignedState {
  if (chargeWork(account, 1) !== null) return state;
  const target = body.places[place]?.base;
  if (target?.kind === "place" && (target.projection.kind === "field" || target.projection.kind === "initialization-field" || target.projection.kind === "element")
    || target?.kind === "checked" && target.projection.kind === "index") return state;
  if (chargeWork(account, state.written.size) !== null || chargeResultEntries(account, state.written.size + 2) !== null) return state;
  const local = rootSlot(body, place, slots);
  const written = new Set(state.written);
  written.add(local);
  let taint = state.taint;
  if (clearsTaint && taint !== null && taintCauseOf(taint, local) !== null) {
    if (chargeWork(account, taint.exceptions.size) !== null || chargeResultEntries(account, taint.exceptions.size + 3) !== null) return state;
    const exceptions = new Map(taint.exceptions);
    exceptions.set(local, null);
    taint = { defaultCause: taint.defaultCause, exceptions };
  }
  return { written, taint };
}

function nativeValueDestination(deps: BodyRoundDeps, body: MirBody,
  invoke: Extract<MirTerminator, { readonly kind: "invoke" }>, block: BlockId,
  immutable: (block: BlockId, term: Extract<MirTerminator, { readonly kind: "invoke" }>) => DataflowStop | null): DataflowResult<PlaceId | null> {
  const { account } = deps;
  const admitted = chargeWork(account, 1);
  if (admitted !== null) return admitted;
  const selected = invoke.operation;
  const { operation, execution, result } = selected.decision;
  const destination = invoke.destination;
  const failure = mirInvocationFailureOf(selected);
  const search = operation.kind === "string-search";
  if (search && (deps.nativeFacts.stringSearch !== "ordinal-utf16" || failure !== deps.nativeFacts.absentAccessFailure
    || selected.permissionScope !== null || invoke.operands.length < 2 || invoke.operands.length > 3))
    return bodyFrontier("A string search needs its selected native access law and operands.");
  const memory = operation.kind === "pointer-read" || operation.kind === "pointer-write";
  if (memory) {
    const write = operation.kind === "pointer-write";
    const unwind = invoke.unwind.kind;
    if (execution.kind !== "invocation" || execution.writesStorage !== write || failure === null
      || failure !== "none" && failure !== deps.nativeFacts.absentAccessFailure
      || (failure === "none" ? unwind !== "none" : failure === "abort" ? unwind !== "abort"
        : unwind !== "handler" && unwind !== "carry" && unwind !== "escape") || selected.permissionScope === null || invoke.step !== null)
      return bodyFrontier("An authored native memory access needs its selected permission and failure law.");
    if (write) {
      if (destination !== null) return bodyFrontier("A native memory store does not produce a result place.");
      return { kind: "complete", value: null };
    }
  }
  const primitive = (search || operation.kind === "native-operator" || operation.kind === "integer-division" || operation.kind === "integer-shift")
    && execution.kind === "invocation" && !execution.writesStorage
    || operation.kind === "conversion" && execution.kind === "pure";
  const text = (operation.kind === "string-operator" && operation.operator === "+"
    || operation.kind === "utf16-string-iteration" && operation.step === "value")
    && execution.kind === "invocation" && !execution.writesStorage;
  const closure = operation.kind === "closure-allocate" && execution.kind === "invocation" && !execution.writesStorage;
  if (destination === null || !memory && (!primitive && !text && !closure || failure === null || failure === "none"
    || (failure === "abort" ? invoke.unwind.kind !== "abort" : invoke.unwind.kind !== "handler" && invoke.unwind.kind !== "escape" && invoke.unwind.kind !== "carry")
    || invoke.step !== null))
    return bodyFrontier("BodyAnalysis needs the selected call, failure or suspension transport for this terminator.");
  const place = body.places[destination];
  if (place?.base.kind !== "local" || place.storage !== result)
    return bodyFrontier("A native value operation needs its exact local result place.");
  const localWork = chargeWork(account, 1);
  if (localWork !== null) return localWork;
  const local = body.locals[place.base.local];
  if (local?.role.kind !== "temporary" || local.mode !== "local" || local.storage !== result)
    return bodyFrontier("A native value operation needs its own temporary result.");
  if (text || closure) {
    const work = chargeWork(account, 2);
    if (work !== null) return work;
    const type = deps.typeOf(result);
    const cut = accountFailure(account);
    if (cut !== null) return cut;
    if (failure !== (deps.nativeFacts.allocationFailure === "abort" ? "abort" : "unwind"))
      return bodyFrontier("An allocating operation requires its selected allocation failure.");
    if (text && type.kind !== "string") return bodyFrontier("A string operation requires its native string result.");
    if (closure && (type.kind !== "callable" || deps.nativeFacts.nativeCallableCreation !== "allocated-reference"
      || selected.permissionScope !== null || invoke.operands.length !== selected.decision.operands.length
      || operation.binding === "receiver" && invoke.operands.length === 0))
      return bodyFrontier("A managed delegate formation requires its actual allocated callable result.");
    if (closure) for (let index = operation.binding === "receiver" ? 1 : 0; index < invoke.operands.length; index += 1) {
      const paid = chargeWork(account, 3);
      if (paid !== null) return paid;
      const operand = invoke.operands[index];
      const captured = operand?.kind === "place" ? body.places[operand.place] : undefined;
      if (captured?.base.kind !== "local" || captured.storage !== selected.decision.operands[index])
        return bodyFrontier("A managed capture requires the selected storage of a local.");
      const holding = valueKind(deps, captured.storage);
      const stop = accountFailure(account);
      if (stop !== null) return stop;
      if (holding === "primitive" || holding === "primitive-sum" || holding === "reference-sum") continue;
      if (holding === null) {
        const nominal = deps.sourceNominalHoldingOf(account, captured.storage);
        if (nominal.kind !== "complete") return nominal;
        if (nominal.value === "reference") continue;
      }
      return bodyFrontier("A managed capture requires its selected native storage.");
    }
    return immutable(block, invoke) ?? { kind: "complete", value: destination };
  }
  const kind = valueKind(deps, result);
  const stop = accountFailure(account);
  if (stop !== null) return stop;
  if (kind !== "primitive") return bodyFrontier("A native value operation needs its selected primitive result.");
  return { kind: "complete", value: destination };
}

function assignedHandler(body: MirBody, unwind: Extract<MirUnwind, { readonly kind: "handler" | "carry" }>,
  state: AssignedState, account: DataflowAccount, slots: StorageSlots): { readonly target: BlockId; readonly state: AssignedState } | null {
  if (chargeWork(account, 1) !== null || chargeResultEntries(account, 1) !== null) return null;
  const assigned = unwind.kind === "carry" || unwind.exception === null ? state : assignDestination(body, unwind.exception, state, account, slots, false);
  return accountFailure(account) === null ? { target: unwind.target, state: assigned } : null;
}

function selectError(left: CallError | null, right: CallError, account: DataflowAccount): CallError {
  if (left === null) return right;
  if (left === right) return left;
  if (chargeWork(account, left.key.length + right.key.length) !== null) return left;
  return left.key <= right.key ? left : right;
}

function taintCauseOf(taint: CellTaint | null, local: number): CallError | null {
  if (taint === null) return null;
  const cause = taint.exceptions.get(local);
  return cause === undefined ? taint.defaultCause : cause;
}

export function unwrittenCause(state: AssignedState, local: number): CallError | null {
  return state.written.has(local) ? null : taintCauseOf(state.taint, local);
}

function sameCause(left: CallError | null, right: CallError | null, account: DataflowAccount): boolean {
  if (left === right) return true;
  if (left === null || right === null) return false;
  if (chargeWork(account, left.key.length + right.key.length) !== null) return false;
  return left.key === right.key;
}

function unionCause(left: CallError | null, right: CallError | null, account: DataflowAccount): CallError | null {
  return right === null ? left : selectError(left, right, account);
}

function retainException(exceptions: Map<number, CallError | null>, local: number, cause: CallError | null,
  defaultCause: CallError, account: DataflowAccount): boolean {
  const same = sameCause(cause, defaultCause, account);
  if (accountFailure(account) !== null) return false;
  if (same) return true;
  if (chargeResultEntries(account, 1) !== null) return false;
  exceptions.set(local, cause);
  return true;
}

function joinTaint(left: CellTaint | null, right: CellTaint | null, account: DataflowAccount): CellTaint | null {
  if (left === null || left === right) return right;
  if (right === null) return left;
  const defaultCause = selectError(left.defaultCause, right.defaultCause, account);
  if (chargeResultEntries(account, 2) !== null) return left;
  const exceptions = new Map<number, CallError | null>();
  for (const [local, cause] of left.exceptions) {
    if (chargeWork(account, 1) !== null
      || !retainException(exceptions, local, unionCause(cause, taintCauseOf(right, local), account), defaultCause, account)) return left;
  }
  for (const [local, cause] of right.exceptions) {
    if (chargeWork(account, 1) !== null) return left;
    if (!left.exceptions.has(local)
      && !retainException(exceptions, local, unionCause(left.defaultCause, cause, account), defaultCause, account)) return left;
  }
  return { defaultCause, exceptions };
}

export function taintUnwritten(state: AssignedState, failure: CallError, account: DataflowAccount): AssignedState {
  const previous = state.taint;
  const defaultCause = selectError(previous?.defaultCause ?? null, failure, account);
  if (chargeResultEntries(account, 3) !== null) return state;
  const exceptions = new Map<number, CallError | null>();
  if (previous !== null) for (const [local, cause] of previous.exceptions) {
    if (chargeWork(account, 1) !== null) return state;
    const result = state.written.has(local) ? cause : selectError(cause, failure, account);
    if (!retainException(exceptions, local, result, defaultCause, account)) return state;
  }
  for (const local of state.written) {
    if (chargeWork(account, 1) !== null) return state;
    if (previous?.exceptions.has(local) !== true
      && !retainException(exceptions, local, previous?.defaultCause ?? null, defaultCause, account)) return state;
  }
  return { written: state.written, taint: { defaultCause, exceptions } };
}

function equalTaint(left: CellTaint | null, right: CellTaint | null, account: DataflowAccount): boolean {
  if (left === right) return true;
  if (left === null || right === null || left.exceptions.size !== right.exceptions.size
    || !sameCause(left.defaultCause, right.defaultCause, account)) return false;
  for (const [local, cause] of left.exceptions) {
    if (chargeWork(account, 1) !== null || !sameCause(cause, taintCauseOf(right, local), account)) return false;
  }
  return true;
}

export function assignedLattice(stateBound: number): Lattice<Assigned> {
  return {
    bottom: null, overflow: null, stateBound,
    isOverflow: () => false,
    equals: (left, right, borrowed) => {
      if (left === right) return true;
      if (left === null || right === null) return false;
      if (left.written !== right.written) {
        if (left.written.size !== right.written.size) return false;
        if (chargeWork(borrowed, left.written.size) !== null) return true;
        for (const local of left.written) if (!right.written.has(local)) return false;
      }
      return equalTaint(left.taint, right.taint, borrowed);
    },
    join: (left, right, borrowed) => {
      if (left === null) return right;
      if (right === null || left === right) return left;
      let written = left.written;
      if (written !== right.written) {
        if (chargeWork(borrowed, written.size) !== null || chargeResultEntries(borrowed, written.size + 1) !== null) return left;
        const common = new Set<number>();
        for (const local of written) if (right.written.has(local)) common.add(local);
        written = common;
      }
      const taint = joinTaint(left.taint, right.taint, borrowed);
      if (chargeResultEntries(borrowed, 1) !== null) return left;
      return { written, taint };
    },
  };
}

type ImmutableOperation = Extract<MirTerminator, { readonly kind: "invoke" } | { readonly kind: "interpolate"; readonly stage: "part" }>;

export function solveAssigned(deps: BodyRoundDeps, input: Pick<BodyRoundInput, "execution" | "mir">, source: ReadCallSource,
  rest: number | null, order: "immediate" | "after-origins", slots: StorageSlots = null,
  staticCellCount = 0, observeCall: ((summary: Summary, call: Extract<MirTerminator, { readonly kind: "call" }>) => DataflowStop | null) | null = null,
  staticSlot: StaticCalleeCells | null = null):
  DataflowResult<StorageAssignment & { readonly reachable: readonly boolean[]; readonly error: CallError | null;
    readonly calls: ReadonlyMap<BlockId, SelectedCall> | null; readonly hasValueCalls: boolean; readonly hasHandleCalls: boolean;
    readonly nativeContentWrites: ReadonlyMap<BlockId, ReadonlyMap<LocalId, NativeContentWrite>> | null;
    readonly arrays: ReadonlyMap<BlockId, Extract<MirTerminator, { readonly kind: "array-start" }>> | null;
    readonly immutableOperations: ReadonlyMap<BlockId, ImmutableOperation> | null;
    readonly allocations: ReadonlyMap<BlockId, Extract<MirTerminator, { readonly kind: "allocate-reference" }>> | null }> {
  const { account } = deps;
  const entry = chargeWork(account, 1);
  if (entry !== null) return entry;
  const { mir: body, execution: { provided } } = input;
  const setup = chargeWork(account, body.locals.length) ?? chargeResultEntries(account, body.locals.length + 2);
  if (setup !== null) return setup;
  const boundary = new Set<LocalId>();
  for (const local of body.locals) {
    if (local.role.kind === "parameter" && (local.role.index < provided || local.role.index === rest)
      || local.role.kind === "receiver"
      || local.role.kind === "capture" && localOwnershipOfMir(local.mode) === "body") boundary.add(local.id);
  }
  let error: CallError | null = null;
  let calls: Map<BlockId, SelectedCall> | null = null;
  let callOutputs: Map<BlockId, PlaceId[]> | null = null;
  let nativeContentWrites: Map<BlockId, Map<LocalId, NativeContentWrite>> | null = null;
  let hasValueCalls = false;
  let hasHandleCalls = false;
  let arrays: Map<BlockId, Extract<MirTerminator, { readonly kind: "array-start" }>> | null = null;
  let immutableOperations: Map<BlockId, ImmutableOperation> | null = null;
  const rememberImmutable = (block: BlockId, term: ImmutableOperation): DataflowStop | null => {
    const read = chargeWork(account, 1);
    if (read !== null || immutableOperations?.has(block)) return read;
    const retain = chargeResultEntries(account, immutableOperations === null ? 2 : 1);
    if (retain !== null) return retain;
    (immutableOperations ??= new Map()).set(block, term);
    return null;
  };
  let allocations: Map<BlockId, Extract<MirTerminator, { readonly kind: "allocate-reference" }>> | null = null;
  let answers: Map<string, RoundCallRead> | null = null;
  const select = (block: BlockId, term: Extract<MirTerminator, { readonly kind: "call" }>): DataflowResult<SelectedCall> => {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    if (calls === null || answers === null) {
      const setup = chargeResultEntries(account, 2);
      if (setup !== null) return setup;
      calls = new Map();
      answers = new Map();
    }
    const known = calls.get(block);
    if (known !== undefined) return { kind: "complete", value: known };
    const keep = chargeResultEntries(account, 1);
    if (keep !== null) return keep;
    const answer = callSummary(deps, body, term, source, (place, effect) => {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      if (effect !== "initialize-on-return") {
        const read = chargeWork(account, 3);
        if (read !== null) return read;
        const base = body.places[place]?.base;
        if (base?.kind !== "local") return bodyFrontier("An opaque native local write requires its actual local place.");
        const writes = nativeContentWrites?.get(block);
        const prior = writes?.get(base.local);
        if (prior !== undefined) return prior === effect ? null : bodyFrontier("One native location retains the same selected holding.");
        const keep = chargeResultEntries(account, writes !== undefined ? 1 : nativeContentWrites === null ? 3 : 2);
        if (keep !== null) return keep;
        if (writes === undefined) (nativeContentWrites ??= new Map()).set(block, new Map([[base.local, effect]]));
        else writes.set(base.local, effect);
        return null;
      }
      const outputs = callOutputs?.get(block);
      const retained = chargeResultEntries(account, outputs !== undefined ? 1 : callOutputs === null ? 3 : 2);
      if (retained !== null) return retained;
      if (outputs === undefined) (callOutputs ??= new Map()).set(block, [place]);
      else outputs.push(place);
      return null;
    }, answers);
    if (answer.kind !== "complete") return answer;
    const selected = answer.value;
    calls.set(block, selected);
    if (isOpenCall(selected)) hasValueCalls = true;
    if (isHandleFormation(selected)) hasHandleCalls = true;
    if (isCallError(selected)) error = selectError(error, selected, account);
    else if (observeCall !== null) {
      const computation = isHandleFormation(selected) ? selected.computation : selected;
      if (!isLeastCall(computation) && !isOpenCall(computation)) {
        const stop = observeCall(computation, term);
        if (stop !== null) return stop;
      }
    }
    return answer;
  };
  const stage = (block: BlockId, term: Extract<MirTerminator, { readonly kind: "array-start" }>): DataflowStop | null => {
    if (arrays?.has(block)) return null;
    const keep = chargeResultEntries(account, arrays === null ? 2 : 1);
    if (keep !== null) return keep;
    (arrays ??= new Map()).set(block, term);
    return null;
  };
  const allocated = (block: BlockId, term: Extract<MirTerminator, { readonly kind: "allocate-reference" }>): DataflowStop | null => {
    const read = chargeWork(account, 1);
    if (read !== null || allocations?.has(block)) return read;
    const keep = chargeResultEntries(account, allocations === null ? 2 : 1);
    if (keep !== null) return keep;
    (allocations ??= new Map()).set(block, term);
    return null;
  };
  const problem = (awaited: AwaitAssignments | null): ForwardProblem<Assigned> => ({
    direction: "forward", boundary: { written: boundary, taint: null },
    lattice: assignedLattice(body.locals.length + staticCellCount + 1),
    statement: (statement, state, borrowed) => transferAssigned(body, statement, state, borrowed, slots),
    terminator: (terminator, state, borrowed, block, resumed) => {
      if (terminator.kind === "indexed-test" || terminator.kind === "absence-test") {
        if (state === null) return [];
        const targets: { readonly target: BlockId; readonly state: AssignedState }[] = [];
        const stop = visitMirControlEdges(terminator, { kind: "targets", admit: () => chargeWork(borrowed, 1) ?? chargeResultEntries(borrowed, 1),
          visit: target => { targets.push({ target, state }); return null; } });
        return stop === null ? targets : [];
      }
      if (terminator.kind === "await" || terminator.kind === "yield" || terminator.kind === "delegate") {
        if (state === null || chargeResultEntries(borrowed, 1) !== null) return [];
        const targets: { readonly target: BlockId; readonly state: AssignedState }[] = [];
        const stop = visitMirControlEdges(terminator, { kind: "edges", admit: () => chargeWork(borrowed, 1) ?? chargeResultEntries(borrowed, 1),
          visit: (role, target, destination) => {
            let incoming = state;
            if (terminator.kind === "await" && awaited !== null) {
              const exit = awaited(block, terminator, role === "resume" ? "return" : "unwind", state.written);
              if (exit.kind !== "complete") return exit;
              if (exit.value !== state.written) {
                const retain = chargeResultEntries(borrowed, 1);
                if (retain !== null) return retain;
                incoming = { written: exit.value, taint: state.taint };
              }
            }
            const assigned = destination === null ? incoming : assignDestination(body, destination, incoming, borrowed, slots, true);
            const failure = accountFailure(borrowed);
            if (failure !== null) return failure;
            targets.push({ target, state: assigned });
            return null;
          } });
        return stop === null ? targets : [];
      }
      if (terminator.kind === "array-start") {
        if (state === null || chargeWork(borrowed, 1) !== null || chargeResultEntries(borrowed, 2) !== null) return [];
        if (order === "immediate" && stage(block, terminator) !== null) return [];
        const local = arrayLocal(body, terminator.place);
        const reset = state.written.has(local) ? resetAssigned(local, state, borrowed) : state;
        if (accountFailure(borrowed) !== null) return [];
        const targets = [{ target: terminator.next, state: reset }];
        for (const unwind of [terminator.extentFailure, terminator.allocationFailure]) {
          if (unwind.kind !== "handler" && unwind.kind !== "carry") continue;
          const handled = assignedHandler(body, unwind, reset, borrowed, slots);
          if (handled === null) return [];
          targets.push(handled);
        }
        return targets;
      }
      if (terminator.kind === "call" || terminator.kind === "invoke" || terminator.kind === "interpolate" || terminator.kind === "check" || terminator.kind === "allocate-reference") {
        if (state === null) return [];
        let next = state;
        let failure: { readonly target: BlockId; readonly state: AssignedState } | null = null;
        if (terminator.kind !== "call") {
          if (terminator.kind === "allocate-reference") {
            if (order === "immediate" && allocated(block, terminator) !== null) return [];
            next = assignDestination(body, terminator.destination, state, borrowed, slots, false);
          }
          if (terminator.kind === "interpolate" && terminator.destination !== null) {
            if (order === "immediate" && rememberImmutable(block, terminator) !== null) return [];
            next = assignDestination(body, terminator.destination, state, borrowed, slots, false);
          }
          if (terminator.kind === "invoke") {
            if (order === "immediate") {
              const destination = nativeValueDestination(deps, body, terminator, block, rememberImmutable);
              if (destination.kind !== "complete") return [];
              if (destination.value !== null) next = assignDestination(body, destination.value, state, borrowed, slots, false);
            } else {
              const read = chargeWork(borrowed, 1);
              if (read !== null) return [];
              if (terminator.destination !== null) next = assignDestination(body, terminator.destination, state, borrowed, slots, false);
            }
          }
          if (terminator.unwind.kind === "handler" || terminator.unwind.kind === "carry") {
            failure = assignedHandler(body, terminator.unwind, state, borrowed, slots);
            if (failure === null) return [];
          }
        } else {
          let selected: SelectedCall;
          if (order === "immediate") {
            const answer = select(block, terminator);
            if (answer.kind !== "complete") return [];
            selected = answer.value;
          } else {
            if (chargeWork(borrowed, 1) !== null) return [];
            selected = selectedCallAt(calls, block);
          }
          if (isLeastCall(selected)) return [];
          if (isCallError(selected)) {
            next = taintUnwritten(state, selected, borrowed);
          } else if (isOpenCall(selected) || isHandleFormation(selected)) {
            const unwind = terminator.unwind;
            if (unwind.kind === "handler" || unwind.kind === "carry") {
              failure = assignedHandler(body, unwind, state, borrowed, slots);
              if (failure === null) return [];
            }
          } else {
            const unwind = terminator.unwind;
            if (selected.unwinds && (unwind.kind === "handler" || unwind.kind === "carry")) {
              const initialized = callExitAssigned(deps, body, terminator, selected, state.written, "unwind", staticSlot);
              if (initialized.kind !== "complete") return [];
              if (chargeWork(borrowed, 1) !== null || chargeResultEntries(borrowed, 2) !== null) return [];
              const incoming = { written: initialized.value, taint: state.taint };
              failure = { target: unwind.target, state: unwind.kind === "carry" || unwind.exception === null ? incoming
                : assignDestination(body, unwind.exception, incoming, borrowed, slots, false) };
            }
            if (!selected.returns) return failure === null ? [] : [failure];
            const initialized = callExitAssigned(deps, body, terminator, selected, state.written, "return", staticSlot);
            if (initialized.kind !== "complete") return [];
            if (initialized.value !== state.written) {
              if (chargeResultEntries(borrowed, 1) !== null) return [];
              next = { written: initialized.value, taint: state.taint };
            }
            if (callOutputs !== null) {
              if (chargeWork(borrowed, 1) !== null) return [];
              for (const place of callOutputs.get(block) ?? []) {
                next = assignDestination(body, place, next, borrowed, slots, true);
                if (accountFailure(borrowed) !== null) return [];
              }
            }
          }
          if (terminator.destination !== null) next = assignDestination(body, terminator.destination, next, borrowed, slots, false);
        }
        if (chargeWork(borrowed, 1) !== null || chargeResultEntries(borrowed, 1) !== null) return [];
        const normal = { target: terminator.next, state: next };
        return failure === null ? [normal] : [normal, failure];
      }
      if ((terminator.kind === "throw" || terminator.kind === "unwind-propagate")
        && (terminator.unwind.kind === "handler" || terminator.unwind.kind === "carry")) {
        const handled = state === null ? null : assignedHandler(body, terminator.unwind, state, borrowed, slots);
        return handled === null ? [] : [handled];
      }
      const target = cleanupTarget(terminator, resumed);
      const count = terminator.kind === "switch" ? terminator.targets.length + 1 : terminator.kind === "goto" || target !== null ? 1 : 0;
      if (chargeWork(borrowed, count) !== null || chargeResultEntries(borrowed, count) !== null) return [];
      if (terminator.kind === "goto") return [{ target: terminator.target, state }];
      if (target !== null) return [{ target, state }];
      if (terminator.kind === "switch") return [...terminator.targets.map(target => ({ target: target.target, state })),
        { target: terminator.otherwise, state }];
      terminatorOperands(terminator);
      return [];
    },
  });
  if (order === "after-origins") {
    const reach: ForwardProblem<true | null> = {
      direction: "forward", boundary: true,
      lattice: { bottom: null, overflow: null, stateBound: 2, isOverflow: () => false,
        equals: (left, right) => left === right, join: (left, right) => left ?? right },
      statement: (_statement, state) => state,
      terminator: (term, state, borrowed, block, resumed) => {
        if (state === null || chargeWork(borrowed, 1) !== null || chargeResultEntries(borrowed, 1) !== null) return [];
        const out: { readonly target: BlockId; readonly state: true }[] = [];
        let normal = true;
        let failing = true;
        if (term.kind === "call") {
          const answer = select(block, term);
          if (answer.kind !== "complete" || isLeastCall(answer.value)) return out;
          const selected = answer.value;
          if (isCallError(selected)) failing = false;
          else if (!isOpenCall(selected) && !isHandleFormation(selected)) {
            normal = selected.returns;
            failing = selected.unwinds;
          }
        } else if (term.kind === "array-start" && stage(block, term) !== null
          || term.kind === "allocate-reference" && allocated(block, term) !== null
          || term.kind === "interpolate" && term.destination !== null && rememberImmutable(block, term) !== null
          || term.kind === "invoke" && nativeValueDestination(deps, body, term, block, rememberImmutable).kind !== "complete") return out;
        const retain = (target: BlockId): DataflowStop | null => {
          const keep = chargeResultEntries(borrowed, 1);
          if (keep === null) out.push({ target, state });
          return keep;
        };
        if (term.kind === "cleanup-resume") {
          const target = cleanupTarget(term, resumed);
          if (target !== null) retain(target);
        } else visitMirControlEdges(term, { kind: "topology", admit: () => chargeWork(borrowed, 1),
          visit: (role, target) => (role === "unwind" || role === "carry" ? failing : normal) ? retain(target) : null });
        return out;
      },
    };
    const reached = solve(body, provided, reach, account);
    if (reached.kind !== "complete") return reached;
    const keep = chargeResultEntries(account, 2);
    if (keep !== null) return keep;
    return { kind: "complete", value: { kind: "reached", entry: reached.value.entry, reachable: reached.value.reachable,
      error, calls, hasValueCalls, hasHandleCalls, arrays, allocations, immutableOperations, nativeContentWrites,
      assign: awaited => {
        const original = accountFailure(account);
        if (original !== null) return original;
        const solved = solve(body, provided, problem(awaited), account);
        return solved.kind === "complete" ? { kind: "complete", value: solved.value.entry } : solved;
      } } };
  }
  const solved = solve(body, provided, problem(null), account);
  if (solved.kind !== "complete") return solved;
  const collect = chargeResultEntries(account, 1);
  if (collect !== null) return collect;
  return { kind: "complete", value: { kind: "assigned", entry: solved.value.entry, reachable: solved.value.reachable, error, calls, hasValueCalls, hasHandleCalls, arrays, allocations,
    immutableOperations, nativeContentWrites } };
}
