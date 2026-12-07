import type { Violation } from "../diag/contract.js";
import type { DefId, LocalId, LocalRef, NodeId, NodeRef, Origin, PlaceId, SigId, TyId } from "../ids/contract.js";
import { placeId } from "../ids/index.js";
import type { Expression } from "../ir-hir/contract.js";
import type { ParameterMapping } from "../ir-infer/contract.js";
import { integerEmbeddingMatches } from "../ir-infer/index.js";
import { nativeIntegerFlowOf, nativeStringConcatenationOf } from "../ir-types/index.js";
import type { TypedOperation } from "../ir-tir/contract.js";
import type { TirSyntaxOccurrence, TypedPhase } from "../ir-tir/contract.js";
import { classConstructionOf } from "../ir-tir/index.js";
import type { ExactRational, LiteralValue, ReceiverAccess, Signature, TypeTerm } from "../ir-types/contract.js";
import { isNativeBinaryFloatPrimitive, literalCompatibilityOf, nativeAbsenceComparisonOf, nativeArrayExtentOf, nativeCarrierHoldingOf, nativeCarrierOf, nativeCoalescingResultOf, nativeFloatingOperandsOf, nativeMixedIntegerOrderOf, nativeIntegerFloatingFlowOf, nativeOptionalIntegerLiteralFitOf } from "../ir-types/index.js";
import type { MirBlock, MirBody, MirLocal, MirOperand, MirPlace, MirRule, MirRvalue, MirStatement, MirTerminator, MirUnwind, MirVerificationContext, MirViolationSite } from "./contract.js";
import { admitWork, chargeWork, densePosition, edgePosition, extentReceiver, findSourceNode, read, reversePostorder, selectedStaticField, selectedStaticRead } from "./verify-control.js";
import type { ControlEdge, ControlFlow, SourceNode, WorkMeter } from "./verify-control.js";
import type { SignatureReference, TypeReference } from "./verify-types.js";
import { ownershipOfMode } from "./local-ownership.js";

export function rvalueOperands(value: MirRvalue): readonly MirOperand[] {
  switch (value.kind) {
    case "use": case "unary": case "convert": return [value.operand];
    case "binary": return [value.left, value.right];
    case "aggregate":
      switch (value.aggregate.kind) {
        case "array": case "tuple": case "fixed-array": return value.aggregate.elements;
        case "object": case "record": return value.aggregate.fields.map(field => field.value);
      }
    case "address-of": return [{ kind: "place", place: value.place }];
    case "closure": return value.captures.map(capture => ({ kind: "place", place: capture.place }));
  }
}

export function terminatorOperands(terminator: MirTerminator): readonly MirOperand[] {
  const operands: MirOperand[] = [];
  const exception = (unwind: MirUnwind): void => {
    if (unwind.kind === "handler" && unwind.exception !== null) operands.push({ kind: "place", place: unwind.exception });
  };
  switch (terminator.kind) {
    case "goto": case "unreachable": case "cleanup-enter": case "cleanup-resume": case "cleanup-discard": return operands;
    case "return": if (terminator.value !== null) operands.push(terminator.value); return operands;
    case "switch": return [terminator.operand];
    case "call":
      if (terminator.callee.kind === "indirect") operands.push(terminator.callee.operand);
      if (terminator.receiver !== null) operands.push(terminator.receiver);
      if (terminator.callee.kind === "body") for (const capture of terminator.callee.captures) operands.push({ kind: "place", place: capture.place });
      for (const argument of terminator.arguments) {
        if (argument.kind === "value") operands.push(argument.operand);
        else if (argument.kind === "place") operands.push({ kind: "place", place: argument.place });
      }
      if (terminator.destination !== null) operands.push({ kind: "place", place: terminator.destination });
      break;
    case "invoke":
      for (const operand of terminator.operands) operands.push(operand);
      if (terminator.destination !== null) operands.push({ kind: "place", place: terminator.destination });
      break;
    case "class-allocate": operands.push({ kind: "place", place: terminator.destination }); break;
    case "check": operands.push({ kind: "place", place: terminator.place }); break;
    case "indexed-test": operands.push({ kind: "place", place: terminator.place }); return operands;
    case "array-start":
      if (terminator.range !== null) operands.push(terminator.range);
      exception(terminator.extentFailure);
      exception(terminator.allocationFailure);
      return operands;
    case "await": operands.push(terminator.operand, { kind: "place", place: terminator.destination }); break;
    case "yield":
      if (terminator.operand !== null) operands.push(terminator.operand);
      operands.push({ kind: "place", place: terminator.destination }, { kind: "place", place: terminator.return.destination });
      break;
    case "delegate":
      operands.push(terminator.iterator, { kind: "place", place: terminator.destination }, { kind: "place", place: terminator.return.destination });
      break;
    case "throw": operands.push(terminator.operand); break;
    case "unwind-propagate": break;
  }
  exception(terminator.unwind);
  return operands;
}

interface IndexChain {
  readonly place: PlaceId;
  readonly parent: IndexChain | null;
}

export interface PlaceLocation {
  readonly root: MirLocal | null;
  readonly indices: IndexChain | null;
  readonly direct: boolean;
}

export function placeLocations(body: MirBody, meter: WorkMeter): ReadonlyMap<PlaceId, PlaceLocation> | null {
  if (!admitWork(meter, 1)) return null;
  const locations = new Map<PlaceId, PlaceLocation>();
  const places = body.places;
  for (let position = 0; position < places.length; position += 1) {
    if (!admitWork(meter, 1)) return null;
    const place = places[position];
    if (place === undefined || !Object.is(place.id, position)) continue;
    const base = place.base;
    switch (base.kind) {
      case "static": locations.set(place.id, { root: null, indices: null, direct: false }); break;
      case "local": {
        const local = densePosition(base.local, body.locals.length) ? body.locals[base.local] : undefined;
        if (local === undefined || !Object.is(local.id, base.local)) continue;
        locations.set(place.id, { root: local, indices: null, direct: true });
        break;
      }
      case "place": case "checked": {
        if (!densePosition(base.place, position)) continue;
        const parent = locations.get(base.place);
        if (parent === undefined) continue;
        const projection = base.projection;
        locations.set(place.id, { root: parent.root, direct: false,
          indices: projection.kind === "index" && projection.operand.kind === "place"
            ? { place: projection.operand.place, parent: parent.indices } : parent.indices });
        break;
      }
    }
  }
  return locations;
}

/**
 * The locals whose storage is live at one point of a body: a leaf holds one word for 32 locals, a node above holds two
 * halves. A set is never changed after it is made, and within one pass there is one object for each contents
 * (`LiveSets`), so two sets are the same object exactly when they hold the same locals, and `meetLive(a, b)` is `a`
 * itself exactly when every local of `a` is in `b`.
 */
export interface LiveSet {
  readonly id: number;
  readonly bits: number;
  readonly low: LiveSet | null;
  readonly high: LiveSet | null;
}

/**
 * The sets of one pass over one body, and the body's account. Every node a change, a meet or a lookup enters is one
 * unit of that account, charged before the node is read; the unit also pays for the one node (and the one map of a
 * new first half) that entering it may make. An operation that finds the account exhausted answers null at once:
 * no further node is entered and nothing more is made, at any depth. `count` is the number of nodes made.
 */
export interface LiveSets {
  readonly meter: WorkMeter;
  readonly leaves: Map<number, LiveSet>;
  readonly pairs: Map<number, Map<number, LiveSet>>;
  count: number;
}

export function leafOf(sets: LiveSets, bits: number): LiveSet {
  let found = sets.leaves.get(bits);
  if (found === undefined) {
    found = { id: sets.count, bits, low: null, high: null };
    sets.count += 1;
    sets.leaves.set(bits, found);
  }
  return found;
}

export function pairOf(sets: LiveSets, low: LiveSet, high: LiveSet): LiveSet {
  let byHigh = sets.pairs.get(low.id);
  if (byHigh === undefined) {
    byHigh = new Map();
    sets.pairs.set(low.id, byHigh);
  }
  let found = byHigh.get(high.id);
  if (found === undefined) {
    found = { id: sets.count, bits: 0, low, high };
    sets.count += 1;
    byHigh.set(high.id, found);
  }
  return found;
}

/** The set with one local made live or not; `span` is the number of locals the set's tree covers. Null: the account is exhausted. */
export function withLocal(sets: LiveSets, set: LiveSet, span: number, local: number, live: boolean): LiveSet | null {
  chargeWork(sets.meter, 1);
  if (sets.meter.exhausted) return null;
  if (set.low === null || set.high === null) return leafOf(sets, live ? set.bits | (1 << local) : set.bits & ~(1 << local));
  const half = span / 2;
  if (local < half) {
    const low = withLocal(sets, set.low, half, local, live);
    return low === null ? null : pairOf(sets, low, set.high);
  }
  const high = withLocal(sets, set.high, half, local - half, live);
  return high === null ? null : pairOf(sets, set.low, high);
}

/** The locals in both sets. Where both sides are the same object nothing is entered. Null: the account is exhausted. */
export function meetLive(sets: LiveSets, left: LiveSet, right: LiveSet): LiveSet | null {
  if (left === right) return left;
  chargeWork(sets.meter, 1);
  if (sets.meter.exhausted) return null;
  if (left.low === null || left.high === null || right.low === null || right.high === null) return leafOf(sets, left.bits & right.bits);
  const low = meetLive(sets, left.low, right.low);
  if (low === null) return null;
  const high = meetLive(sets, left.high, right.high);
  return high === null ? null : pairOf(sets, low, high);
}

/** Whether the local is in the set. Null: the account is exhausted. */
export function liveIn(sets: LiveSets, set: LiveSet, span: number, local: number): boolean | null {
  let current = set;
  let width = span;
  let position = local;
  for (;;) {
    chargeWork(sets.meter, 1);
    if (sets.meter.exhausted) return null;
    if (current.low === null || current.high === null) return (current.bits & (1 << position)) !== 0;
    width /= 2;
    if (position < width) current = current.low;
    else {
      current = current.high;
      position -= width;
    }
  }
}

/** The locals in either set. Where the sets are the same object, or one is the empty set, nothing is entered. Null: the account is exhausted. */
export function joinLive(sets: LiveSets, left: LiveSet, right: LiveSet, empty: LiveSet): LiveSet | null {
  if (left === right || right === empty) return left;
  if (left === empty) return right;
  chargeWork(sets.meter, 1);
  if (sets.meter.exhausted) return null;
  if (left.low === null || left.high === null || right.low === null || right.high === null || empty.low === null || empty.high === null)
    return leafOf(sets, left.bits | right.bits);
  const low = joinLive(sets, left.low, right.low, empty.low);
  if (low === null) return null;
  const high = joinLive(sets, left.high, right.high, empty.high);
  return high === null ? null : pairOf(sets, low, high);
}

/**
 * Calls `visit` for each local of the set in ascending order. One unit for each node entered (an empty subtree is not
 * entered) and one for each local visited, each charged before. False: the account is exhausted.
 */
export function eachLive(sets: LiveSets, set: LiveSet, empty: LiveSet, span: number, visit: (local: number) => void): boolean {
  const walk = (node: LiveSet, blank: LiveSet, offset: number, width: number): boolean => {
    if (node === blank) return true;
    chargeWork(sets.meter, 1);
    if (sets.meter.exhausted) return false;
    if (node.low === null || node.high === null || blank.low === null || blank.high === null) {
      for (let bit = 0; bit < 32; bit += 1) {
        if ((node.bits & (1 << bit)) === 0) continue;
        chargeWork(sets.meter, 1);
        if (sets.meter.exhausted) return false;
        visit(offset + bit);
      }
      return true;
    }
    const half = width / 2;
    return walk(node.low, blank.low, offset, half) && walk(node.high, blank.high, offset + half, half);
  };
  return walk(set, empty, 0, span);
}

/**
 * The locals each place's use reaches: its root local, and the locals of every index operand on the way from the
 * root to it, including those of the index operands' own places. One pass over the place graph (an edge from a
 * projected place to its base place and to its index operand place), with its strongly connected parts found once,
 * so each place's set is made once and shared: a part's set is the union of its successor parts' sets and the local
 * of each member that is a place on a local. A part that holds a place without a location, or reaches one, has no set (null). One unit
 * of the body's account for each place visited, and the set operations' own units. "exhausted": the account ran out.
 */
function placeSets(
  body: MirBody, places: ReadonlyMap<PlaceId, PlaceLocation>, sets: LiveSets, empty: LiveSet, span: number,
  receivers: ProjectionReceiverStorage | null,
): readonly (LiveSet | null)[] | "exhausted" {
  const count = body.places.length;
  const order = new Int32Array(count).fill(-1);
  const low = new Int32Array(count);
  const onStack = new Uint8Array(count);
  const part = new Int32Array(count).fill(-1);
  const result: (LiveSet | null)[] = [];
  const stack: number[] = [];
  const successors = (position: number): readonly number[] => {
    const place = body.places[position];
    if (place === undefined || !Object.is(place.id, position) || place.base.kind === "static" || place.base.kind === "local") return [];
    const next = [place.base.place];
    if (place.base.projection.kind === "index" && place.base.projection.operand.kind === "place") next.push(place.base.projection.operand.place);
    return next;
  };
  let visited = 0;
  let parts = 0;
  for (let root = 0; root < count; root += 1) {
    if (order[root] !== -1) continue;
    const frames: { readonly position: number; readonly next: readonly number[]; edge: number }[] = [];
    const enter = (position: number): boolean => {
      chargeWork(sets.meter, 1);
      if (sets.meter.exhausted) return false;
      order[position] = visited;
      low[position] = visited;
      visited += 1;
      stack.push(position);
      onStack[position] = 1;
      frames.push({ position, next: successors(position), edge: 0 });
      return true;
    };
    if (!enter(root)) return "exhausted";
    for (let frame = frames.at(-1); frame !== undefined; frame = frames.at(-1)) {
      const target = frame.next[frame.edge];
      if (target !== undefined) {
        frame.edge += 1;
        // A target outside the body's places has no location: it is a part of its own with no set.
        if (!densePosition(target, count)) continue;
        if (read(order, target, -1) === -1) { if (!enter(target)) return "exhausted"; }
        else if (onStack[target] === 1) low[frame.position] = Math.min(read(low, frame.position, 0), read(order, target, 0));
        continue;
      }
      frames.pop();
      const parent = frames.at(-1);
      if (parent !== undefined) low[parent.position] = Math.min(read(low, parent.position, 0), read(low, frame.position, 0));
      if (low[frame.position] !== order[frame.position]) continue;
      // The part rooted here: its members are on the stack above it.
      const members: number[] = [];
      for (let member = stack.pop(); member !== undefined; member = stack.pop()) {
        onStack[member] = 0;
        part[member] = parts;
        members.push(member);
        if (member === frame.position) break;
      }
      let set: LiveSet | null = empty;
      for (const member of members) {
        const identity = placeId(member);
        const location = places.get(identity);
        if (location === undefined) { set = null; break; }
        const next = successors(member);
        for (const target of next) {
          const other = densePosition(target, count) ? read(part, target, -1) : -1;
          if (other === parts) continue;
          const joined = other === -1 ? undefined : result[other];
          if (joined === undefined || joined === null) { set = null; break; }
          const union = joinLive(sets, set, joined, empty);
          if (union === null) return "exhausted";
          set = union;
        }
        if (set === null) break;
        if (receivers !== null) {
          if (!admitWork(sets.meter, 1)) return "exhausted";
          const required = receivers.byPlace.get(identity);
          if (required !== undefined) {
            const projected = withLocal(sets, set, span, required, true);
            if (projected === null) return "exhausted";
            set = projected;
          }
        }
        // A projected place's root is its base's, already in the base's set: only a place on a local (no successor) adds it.
        if (location.root === null || next.length > 0) continue;
        const rooted = withLocal(sets, set, span, location.root.id, true);
        if (rooted === null) return "exhausted";
        set = rooted;
      }
      result.push(set);
      parts += 1;
    }
  }
  return Array.from(part, owner => result[owner] ?? null);
}

interface StorageChange {
  readonly fact: number;
  readonly present: boolean;
}

interface StorageUse {
  readonly fact: number;
  readonly site: MirViolationSite;
  readonly receiver?: true;
}

type AccessorInstruction = Extract<MirStatement, { readonly kind: "assign" }> | MirTerminator;

export interface AccessorStatementFrontier {
  readonly demandsAt: (site: AccessorInstruction, implicitExit: boolean, demand: (fact: number) => void) => void;
  readonly depart: ((from: MirBlock, to: MirBlock, forget: (fact: number) => boolean) => boolean) | null;
}

export interface AccessorResultEdge {
  readonly fact: number;
  readonly target: number | null;
}

export interface AccessorFlow {
  readonly count: number;
  readonly localFacts: ReadonlyMap<LocalId, number>;
  readonly writes: ReadonlyMap<AccessorInstruction, number>;
  readonly requirements: ReadonlyMap<AccessorInstruction, readonly number[]>;
  readonly completion: ReadonlyMap<MirTerminator, { readonly fact: number; readonly normal: boolean }>;
  readonly completionAt: (terminator: MirTerminator) => number | undefined;
  readonly statementFrontier: AccessorStatementFrontier | null;
  readonly branches: ReadonlyMap<MirTerminator, { readonly fact: number; readonly target: number;
    readonly completed: number; readonly bypass: number }>;
  readonly resets: ReadonlyMap<MirTerminator, readonly number[]>;
  readonly resultEdges: ReadonlyMap<MirTerminator, AccessorResultEdge> | null;
}

/** What one block contributes, and what the forward reading knows of it. */
interface StorageReading {
  readonly rank: number;
  readonly block: MirBlock;
  /** The last update of each storage fact in the block. */
  readonly changes: readonly StorageChange[];
  /** Findings the block's own markers decide. */
  readonly decided: readonly Violation<MirRule, MirViolationSite>[];
  /** Uses that depend on the facts where the block starts. */
  readonly awaiting: readonly StorageUse[];
  readonly transfer: { readonly fact: number; readonly target: number | null } | null;
  readonly completion: { readonly fact: number; readonly target: number | null; readonly normal: boolean } | null;
  readonly resultEdge: AccessorResultEdge | null;
  readonly receiverResult: number | null;
  /** The facts where the block starts, as far as the edges read so far bring them; null until one arrives. */
  start: LiveSet | null;
  /** The start set the block still has to be read with; null when it is not waiting. */
  waiting: LiveSet | null;
  read: boolean;
  /** The block's outgoing edges, made once in the first scan; a reading again charges their known count before it reads them. */
  readonly edges: readonly ControlEdge[];
  /** The next block in the order of reading; null for the last. A sweep that begins later walks from here, copying nothing. */
  next: StorageReading | null;
}

/**
 * Storage liveness (`storage-live-before-use`): a record uses a local only where its storage is live on every path
 * from a start of the body. One forward fixed point over the judged blocks in reverse postorder: a block's start is
 * the meet of what its incoming edges bring, a start set only loses locals, and a block is read again only when its
 * start lost one. The body's account is charged one unit for each node of the empty set as it is made; for each place
 * visited when the locals each place reaches are found (`placeSets`); for each set node entered by a change, a union,
 * a meet of two different sets, an enumeration of an operand's locals, and the lookup of a use that depends on its
 * block's start; for each local an enumeration visits; for each block of a sweep after the first; and for each
 * outgoing edge of a block read again. When the account is exhausted nothing is reported.
 */
export function verifyStorage(
  body: MirBody, places: ReadonlyMap<PlaceId, PlaceLocation>, control: ControlFlow,
  receivers: ProjectionReceiverStorage | null, accessor: AccessorFlow | null, meter: WorkMeter,
): readonly Violation<MirRule, MirViolationSite>[] {
  // The empty set of the body's width, one node for each level, each charged before it is made; the locals present
  // where an execution starts; and the locals each place's use reaches.
  const sets: LiveSets = { meter, leaves: new Map(), pairs: new Map(), count: 0 };
  chargeWork(meter, 1);
  if (meter.exhausted) return [];
  const locals = body.locals.length;
  if (receivers !== null && !admitWork(meter, 1)) return [];
  const receiverSlots = receivers?.byLocal.size ?? 0;
  const accessorStart = locals + receiverSlots;
  const accessorSlots = accessor?.count ?? 0;
  const departAccessorScope = accessor?.statementFrontier?.depart ?? null;
  const facts = accessorStart + accessorSlots;
  let span = 32;
  let empty = leafOf(sets, 0);
  while (span < facts) {
    chargeWork(meter, 1);
    if (meter.exhausted) return [];
    empty = pairOf(sets, empty, empty);
    span *= 2;
  }
  let entry = empty;
  for (const [position, local] of body.locals.entries()) {
    if (local === undefined || !Object.is(local.id, position)) continue;
    if (local.role.kind !== "parameter" && local.role.kind !== "receiver" && local.role.kind !== "capture"
      && ownershipOfMode(local.mode) !== "external") continue;
    const present = withLocal(sets, entry, span, local.id, true);
    if (present === null) return [];
    entry = present;
  }
  const reaches = placeSets(body, places, sets, empty, span, receivers);
  if (reaches === "exhausted") return [];
  const callable = receivers?.callable ?? null;
  const finding = (fact: number, site: MirViolationSite, receiver?: true): Violation<MirRule, MirViolationSite> => receiver
    ? { rule: "call-receiver-exact", site, detail: [] } : fact < locals
    ? { rule: "storage-live-before-use", site, detail: [{ kind: "number", value: fact }] }
    : { rule: callable?.hasFact(fact) === true ? "operation-selected" : fact < accessorStart ? "projection-valid" : "accessor-path-exact", site, detail: [] };
  // An execution starts at block 0 or at the block of any entry. A block that does not stand at its own position is
  // not read, so what is reachable only through it gets no start and is not judged.
  const starts = control.qualified ? control.entries : [0, ...control.entries];
  const rankOf = new Int32Array(control.length).fill(-1);
  const readings: StorageReading[] = [];
  // Per local, for the block or the record being read: `markedIn` and `usedIn` hold the number of the block and of
  // the record that last marked and last used the local, `liveAfter` what its last marker left.
  if (receiverSlots !== 0 && !admitWork(meter, 3 * receiverSlots)) return [];
  const markedIn = new Int32Array(facts);
  const presentAfter = new Uint8Array(facts);
  const usedIn = new Int32Array(facts);
  let record = 0;
  let last: StorageReading | null = null;
  for (const ordered of reversePostorder(control, starts)) {
    const block = ordered.block;
    if (!control.qualified && !Object.is(block.id, ordered.position)) continue;
    const serial = readings.length + 1;
    if (receivers !== null && !admitWork(meter, 1)) return [];
    const loads = receivers?.byBlock.get(block);
    const marked: number[] = [];
    const decided: Violation<MirRule, MirViolationSite>[] = [];
    const awaiting: StorageUse[] = [];
    const requireFact = (fact: number, site: MirViolationSite, receiver?: true): void => {
      if (markedIn[fact] !== serial) awaiting.push(receiver ? { fact, site, receiver } : { fact, site });
      else if (presentAfter[fact] === 0) decided.push(finding(fact, site, receiver));
    };
    // Within one record, operands in their order, each operand's locals in ascending order, each local once. False:
    // the account is exhausted.
    const use = (operands: readonly MirOperand[], site: MirViolationSite): boolean => {
      record += 1;
      for (const operand of operands) {
        if (operand.kind === "constant") continue;
        const selected = densePosition(operand.place, reaches.length) ? reaches[operand.place] : undefined;
        if (selected === undefined || selected === null) continue;
        const completed = eachLive(sets, selected, empty, span, fact => {
          if (usedIn[fact] === record) return;
          usedIn[fact] = record;
          requireFact(fact, site);
        });
        if (!completed) return false;
      }
      return true;
    };
    const mark = (fact: number, present: boolean): boolean => {
      if (fact >= locals && !admitWork(meter, 1)) return false;
      if (markedIn[fact] !== serial) {
        if (fact >= locals && !admitWork(meter, 3)) return false;
        marked.push(fact);
      }
      markedIn[fact] = serial;
      presentAfter[fact] = present ? 1 : 0;
      return true;
    };
    const usesAccessorFact = (instruction: AccessorInstruction, site: MirViolationSite): boolean => {
      if (accessor === null) return true;
      if (!admitWork(meter, 1)) return false;
      accessor.statementFrontier?.demandsAt(instruction, instruction.kind === "return", fact => requireFact(accessorStart + fact, site));
      if (meter.exhausted) return false;
      const uses = accessor.requirements.get(instruction);
      if (uses !== undefined) for (let position = 0; position < uses.length; position += 1) {
        if (!admitWork(meter, 1)) return false;
        const fact = uses[position];
        if (fact !== undefined) requireFact(accessorStart + fact, site);
      }
      return true;
    };
    const clearSavedReceiver = (place: PlaceId, generated: number | undefined): boolean => {
      if (receivers?.overwritten == null) return true;
      if (!admitWork(meter, 1)) return false;
      const location = places.get(place);
      const root = location?.direct === true ? location.root : null;
      const fact = root === null ? undefined : receivers.overwritten.get(root.id);
      return fact === undefined || fact === generated || mark(fact, false);
    };
    for (const [position, statement] of block.statements.entries()) {
      const site: MirViolationSite = { kind: "instruction", body: body.body, block: block.id, statement: position };
      if (callable !== null && !callable.requireAt(statement.tir, fact => requireFact(fact, site))) return [];
      if (statement.kind === "assign") {
        if (!use([{ kind: "place", place: statement.place }, ...rvalueOperands(statement.value)], site)) return [];
        if (!usesAccessorFact(statement, site)) return [];
        if (accessor !== null) {
          if (!admitWork(meter, 1)) return [];
          const written = accessor.writes.get(statement);
          if (written !== undefined && !mark(accessorStart + written, true)) return [];
        }
        let generated: number | undefined;
        if (loads !== undefined) {
          if (!admitWork(meter, 1)) return [];
          generated = loads.get(position);
          if (generated !== undefined && !mark(generated, true)) return [];
        }
        if (!clearSavedReceiver(statement.place, generated)) return [];
      } else if (statement.kind === "array-element") {
        if (!use([statement.operand], site)) return [];
      } else if (statement.kind === "array-finish") {
        const start = body.blocks[statement.start]?.terminator;
        const root = start?.kind === "array-start" ? places.get(start.place)?.root : undefined;
        if (root != null) mark(root.id, true);
      } else if (statement.kind !== "array-range") {
        const local = densePosition(statement.local, body.locals.length) ? body.locals[statement.local] : undefined;
        if (local === undefined || !Object.is(local.id, statement.local)) continue;
        if (statement.kind === "storage-dead") requireFact(local.id, site);
        mark(local.id, statement.kind === "storage-live");
        if (receivers !== null) {
          if (!admitWork(meter, 1)) return [];
          const cleared = receivers.byLocal.get(local.id);
          if (cleared !== undefined && !mark(cleared, false)) return [];
        }
        if (accessor !== null) {
          if (!admitWork(meter, 1)) return [];
          const cleared = accessor.localFacts.get(local.id);
          if (cleared !== undefined && !mark(accessorStart + cleared, false)) return [];
        }
      }
    }
    const terminator = block.terminator;
    const terminalSite: MirViolationSite = { kind: "instruction", body: body.body, block: block.id, statement: null };
    if (!use(terminatorOperands(terminator), terminalSite) || !usesAccessorFact(terminator, terminalSite)) return [];
    if (receivers?.iteratorUses != null && terminator.kind === "call") {
      if (!admitWork(meter, 2)) return [];
      const fact = receivers.iteratorUses.get(terminator);
      if (fact !== undefined) requireFact(fact, terminalSite, true);
    }
    if (callable !== null && !callable.requireAt(terminator.tir, fact => requireFact(fact, terminalSite))) return [];
    if ("destination" in terminator && terminator.destination !== null && !clearSavedReceiver(terminator.destination, undefined)) return [];
    let transfer: StorageReading["transfer"] = null;
    let completion: StorageReading["completion"] = null;
    let resultEdge: AccessorResultEdge | null = null;
    let receiverResult: number | null = null;
    if (receivers?.results != null) {
      if (!admitWork(meter, 1)) return [];
      receiverResult = receivers.results.get(terminator) ?? null;
    }
    if (accessor !== null) {
      if (!admitWork(meter, 5)) return [];
      const required = accessor.completionAt(terminator);
      if (meter.exhausted) return [];
      if (required !== undefined) requireFact(accessorStart + required, terminalSite);
      const resets = accessor.resets.get(terminator);
      if (resets !== undefined) for (let position = 0; position < resets.length; position += 1) {
        if (!admitWork(meter, 1)) return [];
        const reset = resets[position];
        if (reset !== undefined && !mark(accessorStart + reset, false)) return [];
      }
      const branch = accessor.branches.get(terminator);
      const written = accessor.writes.get(terminator);
      const completed = accessor.completion.get(terminator);
      if (branch !== undefined) {
        if (!admitWork(meter, 2)) return [];
        transfer = { fact: accessorStart + branch.fact, target: branch.target };
        completion = { fact: accessorStart + branch.completed, target: branch.bypass, normal: true };
      } else if (written !== undefined) {
        if (!admitWork(meter, 1)) return [];
        transfer = { fact: accessorStart + written, target: null };
      }
      if (completed !== undefined) {
        if (!admitWork(meter, 1)) return [];
        completion = { fact: accessorStart + completed.fact, target: null, normal: completed.normal };
      }
      if (accessor.resultEdges !== null) {
        if (!admitWork(meter, 1)) return [];
        const result = accessor.resultEdges.get(terminator);
        if (result !== undefined) {
          if (!admitWork(meter, 1)) return [];
          resultEdge = { fact: accessorStart + result.fact, target: result.target };
        }
      }
    }
    if (terminator.kind === "array-start") {
      const root = places.get(terminator.place)?.root;
      if (root != null) mark(root.id, false);
    }
    rankOf[ordered.position] = readings.length;
    const reading: StorageReading = { rank: readings.length, block, changes: marked.map(fact => ({ fact, present: presentAfter[fact] === 1 })),
      decided, awaiting, transfer, completion, resultEdge, receiverResult, start: null, waiting: null, read: false,
      edges: control.edgesAt(ordered.position), next: null };
    if (last !== null) last.next = reading;
    last = reading;
    readings.push(reading);
  }
  for (const start of starts) {
    const reading = readings[read(rankOf, start, -1)];
    if (reading === undefined) continue;
    reading.start = entry;
    reading.waiting = entry;
  }
  for (let from = readings[0] ?? null; from !== null;) {
    // The lowest block made to wait at or behind its reader: where the next sweep begins.
    let again: StorageReading | null = null;
    for (let reading: StorageReading | null = from; reading !== null; reading = reading.next) {
      const arrived = reading.waiting;
      if (arrived === null) continue;
      reading.waiting = null;
      // A block read again pays for its known edges before any of them is read (K-3347).
      const edges = reading.edges;
      if (reading.read) {
        chargeWork(meter, edges.length);
        if (meter.exhausted) return [];
      }
      reading.read = true;
      let leaving = arrived;
      for (const change of reading.changes) {
        const changed = withLocal(sets, leaving, span, change.fact, change.present);
        if (changed === null) return [];
        leaving = changed;
      }
      for (const edge of edges) {
        const target = readings[read(rankOf, edgePosition(edge), -1)];
        if (target === undefined) continue;
        const before = target.start;
        const transfer = reading.transfer;
        const transferred = transfer === null ? leaving : withLocal(sets, leaving, span, transfer.fact,
          transfer.target === null ? edge.kind === "normal" || edge.kind === "resume"
            : edge.kind === "normal" && edge.target === transfer.target);
        if (transferred === null) return [];
        const completion = reading.completion;
        let path = completion === null ? transferred : withLocal(sets, transferred, span, completion.fact,
          completion.normal && edge.kind === "normal" && (completion.target === null || edge.target === completion.target));
        if (path === null) return [];
        const result = reading.resultEdge;
        if (result !== null) {
          if (!admitWork(meter, 1)) return [];
          path = withLocal(sets, path, span, result.fact, edge.kind === "normal" && (result.target === null || result.target === edge.target));
          if (path === null) return [];
        }
        if (reading.receiverResult !== null) {
          if (!admitWork(meter, 1)) return [];
          path = withLocal(sets, path, span, reading.receiverResult, edge.kind === "normal");
          if (path === null) return [];
        }
        if (departAccessorScope !== null) {
          let remaining: LiveSet = path;
          const completed = departAccessorScope(reading.block, target.block, fact => {
            const cleared = withLocal(sets, remaining, span, accessorStart + fact, false);
            if (cleared === null) return false;
            remaining = cleared;
            return true;
          });
          if (!completed) return [];
          path = remaining;
        }
        const met = before === null ? path : meetLive(sets, before, path);
        if (met === null) return [];
        if (met === before) continue;
        target.start = met;
        target.waiting = met;
        if (target.rank <= reading.rank && (again === null || target.rank < again.rank)) again = target;
      }
    }
    if (again !== null) {
      chargeWork(meter, readings.length - again.rank);
      if (meter.exhausted) return [];
    }
    from = again;
  }
  // Findings in the order of the blocks: what each block's own markers decide, then what depends on its start.
  // One lookup for each local the uses of a block await, however many of them there are.
  const violations: Violation<MirRule, MirViolationSite>[] = [];
  const late: Violation<MirRule, MirViolationSite>[] = [];
  if (facts !== locals && !admitWork(meter, 2 * (facts - locals))) return [];
  const answeredIn = new Int32Array(facts);
  const answer = new Uint8Array(facts);
  for (let position = 0; position < control.length; position += 1) {
    const reading = readings[read(rankOf, position, -1)];
    if (reading === undefined || reading.start === null) continue;
    for (const violation of reading.decided) violations.push(violation);
    const serial = reading.rank + 1;
    for (const use of reading.awaiting) {
      if (answeredIn[use.fact] !== serial) {
        answeredIn[use.fact] = serial;
        const present = liveIn(sets, reading.start, span, use.fact);
        if (present === null) return [];
        answer[use.fact] = present ? 1 : 0;
      }
      if (answer[use.fact] === 0) late.push(finding(use.fact, use.site, use.receiver));
    }
  }
  for (const violation of late) violations.push(violation);
  return violations;
}

export interface ValueVerification {
  readonly violations: readonly Violation<MirRule, MirViolationSite>[];
  readonly types: TypeReference[];
  readonly signatures: SignatureReference[];
  readonly stages: boolean;
  readonly projectionReceivers: ProjectionReceiverStorage | null;
}

interface ProjectionReceiverStorage {
  readonly byLocal: ReadonlyMap<LocalId, number>;
  readonly byPlace: ReadonlyMap<PlaceId, number>;
  readonly byBlock: ReadonlyMap<MirBlock, ReadonlyMap<number, number>>;
  readonly results: ReadonlyMap<MirTerminator, number> | null;
  readonly overwritten: ReadonlyMap<LocalId, number> | null;
  readonly callable: SavedCallableStorage | null;
  readonly iteratorUses: ReadonlyMap<MirTerminator, number> | null;
}

interface SavedCallableStorage {
  readonly hasFact: (fact: number) => boolean;
  readonly requireAt: (at: NodeRef, consumeFact: (fact: number) => void) => boolean;
}

interface DirectProjectionReceiver {
  readonly node: NodeId;
  readonly local: LocalRef;
}

type ReceiverLoad =
  | (DirectProjectionReceiver & { readonly block: MirBlock; readonly statement: number })
  | { readonly node: NodeId; readonly local: null; readonly block: MirBlock; readonly statement: number | null };

interface ReceiverHolder {
  readonly cell: LocalId;
  loaded: ReceiverLoad | null;
}

interface ProjectionReceiverUses {
  readonly holders: Map<LocalId, ReceiverHolder>;
  readonly uses: ({ readonly node: NodeId; readonly holder: ReceiverHolder } & (
    | { readonly site: PlaceSite; readonly local: LocalRef | null }
    | { readonly site: Extract<MirViolationSite, { readonly kind: "instruction" }>; readonly local: LocalRef | null;
        readonly consumer: NodeId }
    | { readonly site: Extract<MirViolationSite, { readonly kind: "instruction" }>; readonly local: LocalRef | null;
        readonly iterator: Extract<MirTerminator, { readonly kind: "call" }> }
  ))[];
}

type Assignment = Extract<MirBlock["statements"][number], { readonly kind: "assign" }>;
type PlaceSite = Extract<MirViolationSite, { readonly kind: "place" }>;

function sameSourceLocal(actual: LocalRef | null | undefined, expected: LocalRef): boolean {
  return actual != null && actual.body === expected.body && Object.is(actual.local, expected.local);
}

function sameAuthoredSpan(actual: Origin, expected: Origin): boolean {
  return actual.module === expected.module && Object.is(actual.start, expected.start) && Object.is(actual.length, expected.length);
}

/** Whether a rational is in canonical form: a positive denominator coprime to the numerator; negative zero only for zero. */
function canonicalRational(value: ExactRational, meter: WorkMeter): boolean {
  if (value.denominator <= 0n || value.negativeZero && value.numerator !== 0n) return false;
  if (value.denominator === 1n) return true;
  let left = value.numerator < 0n ? -value.numerator : value.numerator;
  let right = value.denominator;
  while (right !== 0n) {
    chargeWork(meter, 1);
    if (meter.exhausted) return false;
    const remainder = left % right;
    left = right;
    right = remainder;
  }
  return left === 1n;
}

export function verifyValues(
  body: MirBody, context: MirVerificationContext, nodes: ReadonlyMap<NodeId, SourceNode>,
  places: ReadonlyMap<PlaceId, PlaceLocation>, callableReads: ((node: NodeId) => boolean) | null,
  savedCallResults: ((node: NodeId) => boolean) | null, meter: WorkMeter,
): ValueVerification {
  const violations: Violation<MirRule, MirViolationSite>[] = [];
  const types: TypeReference[] = [];
  const signatures: SignatureReference[] = [];
  const result: { violations: typeof violations; types: TypeReference[]; signatures: SignatureReference[];
    stages: boolean; projectionReceivers: ProjectionReceiverStorage | null } =
    { violations, types, signatures, stages: false, projectionReceivers: null };
  let classAllocations: Set<NodeId> | null = null;
  let projectionReceivers: ProjectionReceiverUses | null = null;
  let returnedReceivers: Set<NodeId> | null = null;
  let projectedResults: Set<NodeId> | null = null;
  const hasAllocated = (node: NodeId): boolean => {
    const known = classAllocations ??= new Set();
    if (known.has(node)) return true;
    known.add(node);
    return false;
  };
  if (meter.exhausted) return result;
  const reference = (type: TyId, site: MirViolationSite): boolean => {
    chargeWork(meter, 1);
    if (meter.exhausted) return false;
    types.push({ type, site });
    return true;
  };
  const signatureReference = (signature: SigId, site: MirViolationSite): boolean => {
    chargeWork(meter, 1);
    if (meter.exhausted) return false;
    signatures.push({ signature, site });
    return true;
  };
  const report = (rule: MirRule, site: MirViolationSite): void => { violations.push({ rule, site, detail: [] }); };
  const term = (type: TyId): TypeTerm | null => densePosition(type, context.types.terms.length) ? context.types.terms[type] ?? null : null;
  const staticTarget = (target: Expression<TypedPhase>): DefId | null => {
    while (target.kind === "ParenthesizedExpression") {
      chargeWork(meter, 1);
      if (meter.exhausted) return null;
      target = target.expression;
    }
    return target.kind === "Identifier" && target.tsonic.role === "assignment-target" && target.tsonic.resolution.kind === "static"
      ? target.tsonic.resolution.declaration.owner : selectedStaticField(target);
  };
  const staticUpdateTarget = (node: SourceNode["node"] | undefined): DefId | null => {
    return node?.kind === "PostfixUnaryExpression" || node?.kind === "PrefixUnaryExpression" && node.tsonic.role === "update"
      ? staticTarget(node.operand) : null;
  };
  const placeType = (place: PlaceId, site: MirViolationSite, staticTarget?: DefId | null,
    staticRule: "static-read-exact" | "static-write-exact" = "static-read-exact", initialize = false): TyId | null => {
    const selected = densePosition(place, body.places.length) ? body.places[place] : undefined;
    if (selected === undefined || !Object.is(selected.id, place)) { report("operand-resolves", site); return null; }
    if (staticTarget !== undefined && (selected.base.kind === "static" ? selected.base.definition !== staticTarget : staticTarget !== null))
      report(staticRule, site);
    if (!initialize && (selected.base.kind === "place" || selected.base.kind === "checked")
      && selected.base.projection.kind === "initialization-field") report("projection-valid", site);
    return selected.storage;
  };
  const operandType = (operand: MirOperand, site: MirViolationSite, readFrom: DefId | null = null): TyId | null => {
    if (operand.kind === "place") return placeType(operand.place, site, readFrom);
    if (readFrom !== null) report("static-read-exact", site);
    const constant = densePosition(operand.constant, body.constants.length) ? body.constants[operand.constant] : undefined;
    if (constant === undefined || !Object.is(constant.id, operand.constant)) { report("operand-resolves", site); return null; }
    return constant.type;
  };
  const match = (actual: TyId | null, expected: TyId, rule: MirRule, site: MirViolationSite): void => {
    if (actual !== null && !Object.is(actual, expected)) report(rule, site);
  };
  const callArguments = (call: Extract<MirTerminator, { readonly kind: "call" }>, signature: Signature,
    mappings: readonly ParameterMapping[], hasSource: boolean, site: MirViolationSite): void => {
    if (signature.parameters.length !== call.arguments.length) report("call-arguments-total", site);
    let omitting = false;
    for (const [position, argument] of call.arguments.entries()) {
      const parameter = signature.parameters[position];
      if (argument.kind === "omitted") {
        if (parameter === undefined || !parameter.acceptsOmission || parameter.kind === "rest") report("omission-admitted", site);
        omitting = true;
        continue;
      }
      if (omitting && (parameter === undefined || parameter.kind !== "rest")) report("omission-admitted", site);
      const actual = argument.kind === "value" ? operandType(argument.operand, site) : placeType(argument.place, site);
      if (parameter !== undefined) {
        const mapping = mappings[position];
        if (mapping?.kind === "array-rest") result.stages = true;
        const exact = mapping?.kind === "reference-argument" ? hasSource && argument.kind === "value" && argument.passing === "by-value"
          && actual === mapping.view.caller && mapping.view.formal === parameter.type : actual === null || Object.is(actual, parameter.type);
        if (argument.passing !== parameter.passing || !exact)
          violations.push({ rule: "argument-passing-exact", site, detail: [{ kind: "number", value: position }] });
      }
    }
  };
  const selectedType = (node: SourceNode | undefined): TyId | null => {
    if (node === undefined) return null;
    const payload = node.node.tsonic;
    return payload !== null && "convertedType" in payload ? payload.type : null;
  };
  const numeric = (decision: TypedOperation["decision"], identity: Extract<TypedOperation["decision"]["operation"], { kind: "conversion" }>,
    site: MirViolationSite): void => {
    if (!admitWork(meter, 2)) return;
    const flow = nativeIntegerFlowOf(term(identity.from) ?? undefined, term(identity.to) ?? undefined, context.selectedNativeFacts,
      work => admitWork(meter, work) ? null : meter);
    if (flow.kind === "resource-stop") return;
    const embedding = identity.embedding;
    if (embedding.kind !== "conversion" || !integerEmbeddingMatches(flow, embedding.check) || decision.execution.kind !== "pure"
      || decision.operands.length !== 1 || decision.operands[0] !== identity.from || decision.result !== identity.to
      || embedding.proof.steps[embedding.proof.conclusion]?.rule !== "numeric") report("operation-selected", site);
  };
  const operationResult = (value: MirRvalue & { readonly kind: "unary" | "binary" | "convert" }, source: SourceNode | undefined,
    site: MirViolationSite): TyId | null => {
    const decision = value.operation.decision;
    const operands = rvalueOperands(value);
    for (let position = 0; position < decision.operands.length; position += 1) {
      chargeWork(meter, 1);
      if (meter.exhausted) return null;
      const type = decision.operands[position];
      if (type !== undefined && !reference(type, site)) return null;
    }
    if (decision.operands.length !== operands.length) report("operation-selected", site);
    for (const [position, operand] of operands.entries()) {
      const actual = operandType(operand, site);
      const expected = decision.operands[position];
      if (expected !== undefined) match(actual, expected, "operation-selected", site);
    }
    if (!reference(decision.result, site)) return null;
    const identity = decision.operation;
    if (identity.kind === "string-operator" && identity.operator === "+") report("operation-selected", site);
    if (identity.kind === "floating-arithmetic" || identity.kind === "mixed-integer-comparison") {
      const first = decision.operands[0], second = decision.operands[1];
      const left = first === undefined || !densePosition(first, context.types.terms.length) ? null : nativeCarrierOf(context.types, first, term);
      if (meter.exhausted) return null;
      const right = second === undefined || !densePosition(second, context.types.terms.length) ? null : nativeCarrierOf(context.types, second, term);
      if (meter.exhausted) return null;
      if (identity.kind === "mixed-integer-comparison") {
        const pair = left === null || right === null ? null : nativeMixedIntegerOrderOf(left, right, context.selectedNativeFacts, work => admitWork(meter, work));
        if (meter.exhausted) return null;
        const result = term(decision.result);
        if (meter.exhausted) return null;
        if (value.kind !== "binary" || decision.execution.kind !== "pure" || pair?.kind !== "selected" || pair.left !== identity.left
          || pair.right !== identity.right || result?.kind !== "primitive" || result.primitive !== "bool") report("operation-selected", site);
      } else {
        const proof = left === null || right === null ? null : nativeFloatingOperandsOf(left, right, identity.operator,
          context.selectedNativeFacts, work => admitWork(meter, work) ? null : meter);
        if (proof?.kind === "resource-stop") return null;
        if (value.kind !== "binary" || decision.execution.kind !== "pure" || proof?.kind !== "complete"
          || proof.carrier !== identity.carrier || proof.type !== decision.result || proof.widening !== identity.widening)
          report("operation-selected", site);
      }
    } else if (identity.kind === "conversion" && identity.embedding.kind === "conversion" && identity.embedding.conversion === "numeric") {
      numeric(decision, identity, site);
      if (meter.exhausted) return null;
      if (value.kind !== "convert") report("operation-selected", site);
    } else if (identity.kind === "conversion" && identity.embedding.kind === "conversion" && identity.embedding.conversion === "integer-to-float") {
      const from = term(identity.from);
      if (meter.exhausted) return null;
      const to = term(identity.to);
      if (meter.exhausted) return null;
      const proof = nativeIntegerFloatingFlowOf(from ?? undefined, to ?? undefined, context.selectedNativeFacts,
        work => admitWork(meter, work) ? null : meter);
      if (proof.kind === "resource-stop") return null;
      if (value.kind !== "convert" || proof.kind !== "fits" || identity.embedding.check.kind !== "none"
        || decision.execution.kind !== "pure" || identity.embedding.proof.steps[identity.embedding.proof.conclusion]?.rule !== identity.embedding.conversion)
        report("operation-selected", site);
    } else if (identity.kind === "conversion" && identity.embedding.kind === "conversion" && identity.embedding.conversion === "optional-integer-literal") {
      const proof = nativeOptionalIntegerLiteralFitOf(context.types, identity.from, identity.to, context.selectedNativeFacts,
        type => context.types.terms[type], work => admitWork(meter, work));
      if (proof.kind === "resource-stop") return null;
      if (value.kind !== "convert" || proof.kind !== "compatible" || identity.embedding.check.kind !== "none"
        || decision.execution.kind !== "pure" || identity.embedding.proof.steps[identity.embedding.proof.conclusion]?.rule !== identity.embedding.conversion)
        report("operation-selected", site);
    } else if (value.kind === "binary" && identity.kind === "native-operator" && isNativeBinaryFloatPrimitive(identity.carrier)
      && (identity.operator === "+" || identity.operator === "-" || identity.operator === "*")) {
      report("operation-selected", site);
    }
    if (identity.kind === "absence-test" && value.kind === "binary") {
      if (!admitWork(meter, 1)) return null;
      const left = decision.operands[0];
      const right = decision.operands[1];
      const result = term(decision.result);
      const first = left === undefined ? undefined : term(left) ?? undefined;
      const second = right === undefined ? undefined : term(right) ?? undefined;
      const optional = first?.kind === "optional" ? first : second?.kind === "optional" ? second : null;
      let qualifiedPresent: TyId | null = null;
      if (optional !== null && term(optional.value)?.kind === "shape") {
        if (!admitWork(meter, 1)) return null;
        const occurrence = source?.node;
        const selected = occurrence?.kind === "BinaryExpression" && occurrence.tsonic.role === "comparison"
          && occurrence.tsonic.operation.kind === "decided" ? occurrence.tsonic.operation.decision.decision : null;
        if (selected?.kind === "selected" && selected.operation.kind === "absence-test" && selected.operation.negated === identity.negated
          && selected.operands.length === 2 && selected.operands[0] === left && selected.operands[1] === right && selected.result === decision.result)
          qualifiedPresent = optional.value;
      }
      const comparison = nativeAbsenceComparisonOf(first, second, term, qualifiedPresent);
      if (meter.exhausted) return null;
      if (comparison !== "native-absence" || decision.execution.kind !== "pure" || result?.kind !== "primitive" || result.primitive !== "bool")
        report("operation-selected", site);
    }
    if (identity.kind === "array-extent") {
      if (!admitWork(meter, 1)) return null;
      const receiver = decision.operands[0];
      const carrier = receiver === undefined ? null : term(receiver);
      const result = term(decision.result);
      const occurrence = source?.node;
      const expression = occurrence?.kind === "PropertyAccessExpression" ? occurrence.expression : null;
      const local = expression?.kind === "Identifier" && expression.tsonic.role === "value"
        && expression.tsonic.resolution.kind === "local" ? expression.tsonic.resolution.local : null;
      const actual = value.kind === "unary" && value.operand.kind === "place" ? body.places[value.operand.place]?.base : null;
      const actualLocal = actual?.kind === "local" ? body.locals[actual.local]?.source : null;
      if (value.kind !== "unary" || decision.execution.kind !== "pure" || decision.operands.length !== 1
        || (carrier?.kind !== "array" && carrier?.kind !== "fixed-array") || result?.kind !== "primitive"
        || result.primitive !== nativeArrayExtentOf(context.selectedNativeFacts.arrayExtents, carrier.kind)
        || identity.holding !== nativeCarrierHoldingOf(context.selectedNativeFacts.carrierHolding, carrier.kind)
        || identity.holding === "in-place" && actual === null
        || local !== null && (actualLocal?.body !== local.body || actualLocal.local !== local.local))
        report("operation-selected", site);
    }
    if (identity.kind === "string-extent") {
      if (!admitWork(meter, 2)) return null;
      const receiver = decision.operands[0];
      const carrier = receiver === undefined ? null : term(receiver);
      const result = term(decision.result);
      if (meter.exhausted) return null;
      const occurrence = source?.node;
      const extent = context.selectedNativeFacts.stringExtent;
      if (value.kind !== "unary" || occurrence?.kind !== "PropertyAccessExpression" || occurrence.tsonic.role !== "string-extent"
        || decision.execution.kind !== "pure" || decision.operands.length !== 1
        || carrier?.kind !== "string" && (carrier?.kind !== "literal" || carrier.value.kind !== "string")
        || extent === null || result?.kind !== "primitive" || result.primitive !== extent.result)
        report("operation-selected", site);
      else {
        if (!admitWork(meter, 1)) return null;
        const authored = extentReceiver(occurrence.expression, meter);
        if (authored === null || !verifySourceOperand(authored, value.operand, occurrence.id, site)) return null;
      }
    }
    if (identity.kind === "class-test") {
      if (!admitWork(meter, 3)) return null;
      const occurrence = source?.node;
      const result = term(decision.result);
      if (meter.exhausted) return null;
      if (occurrence?.kind !== "BinaryExpression" || occurrence.operatorToken.kind !== "InstanceOfKeyword"
        || identity.qualifier.node !== occurrence.right.id || value.kind !== "unary" || decision.execution.kind !== "pure"
        || decision.operands.length !== 1 || result?.kind !== "primitive" || result.primitive !== "bool") {
        report("operation-selected", site);
      } else {
        let subject = occurrence.left;
        while (subject.kind === "ParenthesizedExpression") {
          if (!admitWork(meter, 1)) return null;
          subject = subject.expression;
        }
        if (subject.kind === "Identifier" && subject.tsonic.role === "value" && subject.tsonic.resolution.kind === "local"
          && subject.tsonic.conversion.kind === "identity" && subject.tsonic.narrowing === null) {
          if (!admitWork(meter, 2)) return null;
          const base = value.operand.kind === "place" ? body.places[value.operand.place]?.base : undefined;
          const actual = base?.kind === "local" ? body.locals[base.local]?.source : undefined;
          if (!sameSourceLocal(actual, subject.tsonic.resolution.local)) report("operation-selected", site);
        }
      }
    }
    if (value.kind === "convert") {
      if (!reference(value.to, site)) return null;
      match(decision.result, value.to, "operation-selected", site);
    }
    return decision.result;
  };
  const retainReceiverLoad = (destination: PlaceId | null, operand: MirOperand, source: SourceNode["node"] | undefined,
    instruction: Assignment, block: MirBlock, statement: number): boolean => {
    if (destination === null || source === undefined || operand.kind !== "place") return true;
    if (callableReads !== null && !admitWork(meter, 1)) return false;
    const savedCallable = callableReads?.(source.id) === true;
    if (projectionReceivers === null && !savedCallable) return true;
    if (!admitWork(meter, 1)) return false;
    const output = places.get(destination);
    if (output?.direct !== true || output.root === null) return true;
    let holder = projectionReceivers?.holders.get(output.root.id);
    if (holder === undefined) {
      if (!savedCallable || output.root.role.kind !== "temporary") return true;
      if (!admitWork(meter, projectionReceivers === null ? 5 : 2)) return false;
      const ready = projectionReceivers ??= { holders: new Map(), uses: [] };
      holder = { cell: output.root.id, loaded: null };
      ready.holders.set(output.root.id, holder);
    }
    if (!admitWork(meter, 1)) return false;
    const input = places.get(operand.place);
    const shared = savedCallable ? selectedStaticRead(source) : null;
    if (shared !== null) {
      if (!admitWork(meter, 1)) return false;
      const base = body.places[operand.place]?.base;
      if (base?.kind !== "static" || base.definition !== shared || instruction.step !== null
        || !sameAuthoredSpan(instruction.origin, source.origin) || holder.loaded !== null) {
        report("operation-selected", { kind: "instruction", body: body.body, block: block.id, statement });
      } else holder.loaded = { node: source.id, local: null, block, statement };
      return true;
    }
    const classView = source.kind === "Identifier" && source.tsonic.role === "value" && source.tsonic.narrowing?.kind === "class-narrowed";
    if (classView) {
      if (!admitWork(meter, 1)) return false;
      const checked = body.places[operand.place]?.base;
      if (checked?.kind !== "checked" || checked.projection.kind !== "refined"
        || checked.tir.body !== context.source.body || checked.tir.node !== source.id) return true;
    } else if (input?.direct !== true) return true;
    const local = input?.root?.source;
    if (local == null) return true;
    if (!admitWork(meter, 1)) return false;
    if (instruction.step !== null || !sameAuthoredSpan(instruction.origin, source.origin)) return true;
    if (!admitWork(meter, 1)) return false;
    if (savedCallable && holder.loaded !== null) {
      report("operation-selected", { kind: "instruction", body: body.body, block: block.id, statement });
      return true;
    }
    holder.loaded = { node: source.id, local, block, statement };
    return true;
  };
  const retainReceiverUse = (parent: MirPlace, holding: ReceiverAccess, node: NodeId, local: LocalRef | null,
    site: PlaceSite): ProjectionReceiverUses | null | false => {
    if (parent.base.kind !== "local") { report("projection-valid", site); return projectionReceivers; }
    if (holding === "in-place") {
      if (!admitWork(meter, 1)) return false;
      if (local === null || !sameSourceLocal(places.get(parent.id)?.root?.source, local)) report("projection-valid", site);
      return projectionReceivers;
    }
    if (projectionReceivers === null && !admitWork(meter, 3)) return false;
    const ready = projectionReceivers ?? { holders: new Map<LocalId, ReceiverHolder>(), uses: [] };
    const cell = parent.base.local;
    let holder = ready.holders.get(cell);
    if (holder === undefined) {
      if (!admitWork(meter, 2)) return false;
      holder = { cell, loaded: null };
      ready.holders.set(cell, holder);
    }
    if (!admitWork(meter, 1)) return false;
    ready.uses.push({ holder, node, local, site });
    return ready;
  };
  const receiverHolder = (cell: LocalId): ReceiverHolder | null => {
    if (projectionReceivers === null && !admitWork(meter, 3)) return null;
    const ready: ProjectionReceiverUses = projectionReceivers ??= { holders: new Map(), uses: [] };
    let holder = ready.holders.get(cell);
    if (holder === undefined) {
      if (!admitWork(meter, 2)) return null;
      holder = { cell, loaded: null };
      ready.holders.set(cell, holder);
    }
    return holder;
  };
  const retainExpressionUse = (cell: LocalId, node: NodeId, local: LocalRef | null,
    site: Extract<MirViolationSite, { readonly kind: "instruction" }>, consumer: NodeId | Extract<MirTerminator, { readonly kind: "call" }>): boolean => {
    const holder = receiverHolder(cell);
    if (holder === null || !admitWork(meter, 2)) return false;
    const ready = projectionReceivers;
    if (ready === null) throw new Error("A callable holder requires its owning projection inventory.");
    ready.uses.push(typeof consumer === "number" ? { holder, node, local, site, consumer } : { holder, node, local, site, iterator: consumer });
    return true;
  };
  const verifySourceOperand = (expression: Expression<TypedPhase>, operand: MirOperand,
    consumer: NodeId | Extract<MirTerminator, { readonly kind: "call" }>, site: MirViolationSite): boolean => {
    if (!admitWork(meter, 1)) return false;
    if (operand.kind === "constant") {
      const value = body.constants[operand.constant]?.value;
      if ((expression.kind === "StringLiteral" || expression.kind === "NoSubstitutionTemplateLiteral")
        && expression.tsonic.role === "value" && value?.kind === "literal" && value.value.kind === "string") {
        const authored = expression.tsonic.value;
        const actual = value.value.value;
        if (!admitWork(meter, authored.length + actual.length)) return false;
        if (actual === authored) return true;
      }
      report("operation-selected", site);
      return true;
    }
    const base = body.places[operand.place]?.base;
    if ((base?.kind === "place" || base?.kind === "checked") && base.tir.body === body.body && base.tir.node === expression.id) return true;
    if (expression.kind === "Identifier" && expression.tsonic.role === "value" && expression.tsonic.resolution.kind === "local") {
      const root = base?.kind === "local" ? body.locals[base.local] : undefined;
      if (typeof consumer !== "number" && root?.role.kind === "temporary" && site.kind === "instruction")
        return retainExpressionUse(root.id, expression.id, expression.tsonic.resolution.local, site, consumer);
      if (!sameSourceLocal(root?.source, expression.tsonic.resolution.local)) report("operation-selected", site);
      return true;
    }
    const location = places.get(operand.place);
    if ((expression.kind === "CallExpression" || selectedStaticRead(expression) !== null)
      && location?.direct === true && location.root?.role.kind === "temporary"
      && site.kind === "instruction") return retainExpressionUse(location.root.id, expression.id, null, site, consumer);
    report("operation-selected", site);
    return true;
  };
  const useType = (operand: MirOperand, source: SourceNode["node"] | undefined, site: MirViolationSite): TyId | null => {
    const selected = source?.kind === "Identifier" ? source.tsonic : null;
    if (selected !== null && (selected.role === "value" || selected.role === "assignment-target") && selected.resolution.kind === "static") {
      const read = selected.role === "value" ? selected.type : selected.access.kind === "read-write" ? selected.access.read : null;
      if (read !== null) {
        const actual = operandType(operand, site, selected.resolution.declaration.owner);
        match(actual, read, "static-read-exact", site);
        return actual;
      }
    }
    if (source?.kind === "PropertyAccessExpression") {
      const field = selectedStaticField(source);
      const phase = source.tsonic;
      const read = phase.role === "value" ? phase.type
        : phase.role === "assignment-target" && phase.access.kind === "read-write" ? phase.access.read : null;
      if (field !== null && read !== null) {
        const actual = operandType(operand, site, field);
        match(actual, read, "static-read-exact", site);
        return actual;
      }
    }
    return operandType(operand, site);
  };
  const rvalueType = (value: Exclude<MirRvalue, { readonly kind: "use" }>, node: SourceNode | undefined, site: MirViolationSite): TyId | null => {
    switch (value.kind) {
      case "unary": case "binary": case "convert": return operationResult(value, node, site);
      case "aggregate": {
        const expected = selectedType(node);
        if (expected !== null) match(value.type, expected, "operation-selected", site);
        const selected = term(value.type);
        const aggregate = value.aggregate;
        const operands = rvalueOperands(value);
        const authored = node?.node;
        if (aggregate.kind === "tuple" && authored?.kind === "ArrayLiteralExpression") {
          const phase = authored.tsonic;
          const construction = phase.role === "value" && phase.construction.kind === "decided" ? phase.construction.decision.decision : null;
          if (construction?.operation.kind !== "array-construction" || construction.execution.kind !== "pure"
            || construction.result !== value.type || construction.operands.length !== operands.length
            || construction.operation.parts.length !== operands.length || authored.elements.nodes.length !== operands.length
            || nativeCarrierHoldingOf(context.selectedNativeFacts.carrierHolding, "tuple") !== "in-place")
            report("operation-selected", site);
        }
        switch (aggregate.kind) {
          case "array": case "tuple": case "fixed-array": {
            if (selected !== null && selected.kind !== aggregate.kind) report("assignment-type", site);
            if (selected !== null && selected.kind === "fixed-array" && BigInt(aggregate.elements.length) !== selected.extent.length) report("assignment-type", site);
            let requiredTypes: readonly TyId[] | null = null;
            if (selected !== null && selected.kind === "tuple") {
              const prefixTypes: TyId[] = [];
              let required = 0;
              let rest = false;
              let prefix = true;
              for (const element of selected.elements) {
                if (element.kind === "required") {
                  required += 1;
                  if (prefix) prefixTypes.push(element.type);
                } else {
                  prefix = false;
                  if (element.kind === "rest") rest = true;
                }
              }
              if (aggregate.elements.length < required || !rest && aggregate.elements.length > selected.elements.length)
                report("assignment-type", site);
              requiredTypes = prefixTypes;
            }
            for (const [position, operand] of operands.entries()) {
              const actual = operandType(operand, site);
              if (selected !== null && (selected.kind === "array" || selected.kind === "fixed-array")) match(actual, selected.element, "assignment-type", site);
              if (requiredTypes !== null) {
                const expected = requiredTypes[position];
                if (expected !== undefined) match(actual, expected, "assignment-type", site);
              }
            }
            break;
          }
          case "object": case "record":
            for (const field of aggregate.fields) {
              const actual = operandType(field.value, site);
              const member = field.member.decision;
              if (member.read !== null && member.write !== null && Object.is(member.read, member.write))
                match(actual, member.read, "assignment-type", site);
            }
            break;
        }
        if (!reference(value.type, site)) return null;
        return value.type;
      }
      case "address-of": {
        placeType(value.place, site);
        if (!reference(value.type, site)) return null;
        const expected = selectedType(node);
        if (expected !== null) match(value.type, expected, "operation-selected", site);
        return value.type;
      }
      case "closure":
        for (const capture of value.captures) {
          if (placeType(capture.place, site) === null) continue;
          const location = places.get(capture.place);
          if (location === undefined) continue;
          const source = location.root === null ? null : location.root.source;
          if (source === null || source.body !== capture.local.body || !Object.is(source.local, capture.local.local))
            report("capture-location-exact", site);
        }
        return selectedType(node);
    }
  };
  for (let position = 0; position < body.locals.length; position += 1) {
    chargeWork(meter, 1);
    if (meter.exhausted) return result;
    const local = body.locals[position];
    if (local === undefined) continue;
    const site: MirViolationSite = { kind: "local", body: body.body, local: local.id };
    if (!reference(local.storage, site)) return result;
    if (local.role.kind === "completion") {
      const selected = term(local.storage);
      if (selected !== null && !(selected.kind === "primitive" && selected.primitive === "int32")) report("completion-selector-total", site);
    }
  }
  // A literal constant is a value of its declared type: `literalHolds` below states what each declared type holds.
  const literalHeld = (value: LiteralValue, type: TyId): boolean => {
    const result = literalCompatibilityOf(context.types, type, value, context.selectedNativeFacts, {
      numericRepresentation: "literal-operand",
      typeOf: selected => {
        chargeWork(meter, 1);
        return meter.exhausted ? null : context.types.terms[selected];
      },
      admit: (work, entries) => {
        chargeWork(meter, work);
        if (meter.exhausted) return false;
        chargeWork(meter, entries);
        return !meter.exhausted;
      },
    });
    switch (result.kind) {
      case "compatible": case "malformed-type": return true;
      case "incompatible": case "resource-stop": return false;
      case "needs-selected-evidence":
        throw new TypeError(`ir-mir: missing selected literal ${result.requirement} evidence for type ${result.type} (${result.primitive ?? "checked association"})`);
    }
  };
  for (let position = 0; position < body.constants.length; position += 1) {
    chargeWork(meter, 1);
    if (meter.exhausted) return result;
    const constant = body.constants[position];
    if (constant === undefined) continue;
    const site: MirViolationSite = { kind: "constant", body: body.body, constant: constant.id };
    if (!reference(constant.type, site)) return result;
    // A number literal's rational is checked for canonical form first, once, whatever the declared type.
    const literal = constant.value.kind === "literal" ? constant.value.value : null;
    const invalid = literal !== null && (literal.kind === "number" && !canonicalRational(literal.value, meter)
      || !literalHeld(literal, constant.type));
    if (meter.exhausted) return result;
    if (invalid) report("constant-type", site);
  }
  for (let position = 0; position < body.places.length; position += 1) {
    chargeWork(meter, 1);
    if (meter.exhausted) return result;
    const place = body.places[position];
    if (place === undefined) continue;
    const site: MirViolationSite = { kind: "place", body: body.body, place: place.id };
    if (!reference(place.storage, site)) return result;
    if (place.base.kind !== "place" && place.base.kind !== "checked" || !densePosition(place.base.place, position)) continue;
    const parent = body.places[place.base.place];
    if (parent === undefined || !Object.is(parent.id, place.base.place)) continue;
    if ((parent.base.kind === "place" || parent.base.kind === "checked") && parent.base.projection.kind === "initialization-field")
      report("projection-valid", site);
    const parentTerm = term(parent.storage);
    const projection = place.base.projection;
    let projected: TyId | null = null;
    switch (projection.kind) {
      case "field": {
        if (place.base.tir.body !== context.source.body) break;
        if (!admitWork(meter, 1)) return result;
        const source = findSourceNode(nodes, place.base.tir.node)?.node;
        if (source?.kind !== "PropertyAccessExpression") break;
        const phase = source.tsonic;
        if (phase.role !== "value" && phase.role !== "assignment-target" || phase.selection.kind !== "decided") break;
        const location = phase.selection.decision.decision.location;
        if (location.kind !== "data") break;
        if (!admitWork(meter, 1)) return result;
        const expression = source.expression;
        let receiver = expression;
        while (receiver.kind === "ParenthesizedExpression") {
          if (!admitWork(meter, 1)) return result;
          receiver = receiver.expression;
        }
        if (receiver.kind === "CallExpression" && location.receiver === "by-reference") {
          if (!admitWork(meter, 2)) return result;
          const held = places.get(parent.id);
          const offered = projection.member.decision.location;
          if (held?.direct !== true || held.root?.role.kind !== "temporary"
            || offered.kind !== "data" || offered.receiver !== location.receiver) {
            report("projection-valid", site);
            break;
          }
          const retained = retainReceiverUse(parent, location.receiver, receiver.id, null, site);
          if (retained === false || !admitWork(meter, projectedResults === null ? 2 : 1)) return result;
          projectionReceivers = retained;
          (projectedResults ??= new Set()).add(receiver.id);
          break;
        }
        if (receiver !== expression || receiver.kind !== "Identifier") break;
        const read = receiver.tsonic;
        if (read.role !== "value" || read.resolution.kind !== "local" || read.conversion.kind !== "identity"
          || read.narrowing?.kind === "narrowed") break;
        const offered = projection.member.decision.location;
        if (offered.kind !== "data" || offered.receiver !== location.receiver) {
          report("projection-valid", site);
          break;
        }
        const retained = retainReceiverUse(parent, location.receiver, receiver.id, read.resolution.local, site);
        if (retained === false) return result;
        projectionReceivers = retained;
        break;
      }
      case "initialization-field": {
        if (!admitWork(meter, 2)) return result;
        const node = place.base.tir.body === body.body ? findSourceNode(nodes, place.base.tir.node)?.node : undefined;
        if (projection.placement === "formal") {
          if (!admitWork(meter, 2)) return result;
          const receiver = parent.base.kind === "local" ? body.locals[parent.base.local] : undefined;
          if (place.base.kind !== "place" || node?.kind !== "Parameter" || node.tsonic.receiverField === undefined
            || projection.field.owner !== node.tsonic.declaration || projection.field.node !== node.id
            || receiver?.role.kind !== "receiver" || context.source.classReceiver?.storage !== parent.storage)
            report("projection-valid", site);
          if (node?.kind === "Parameter") projected = node.tsonic.storage;
          break;
        }
        const plan = classConstructionOf(node);
        const step = plan !== null && densePosition(projection.placement, plan.steps.length) ? plan.steps[projection.placement] : undefined;
        if (place.base.kind !== "place" || step?.kind !== "initialize-field" || step.declaration.owner !== projection.field.owner
          || step.declaration.node !== projection.field.node || parent.storage !== plan?.receiver.storage)
          report("projection-valid", site);
        break;
      }
      case "element":
        if (place.base.tir.body === context.source.body) {
          const source = findSourceNode(nodes, place.base.tir.node);
          if (source?.node.kind === "BindingElement" && (source.bindingOrdinal === null || source.bindingOrdinal !== projection.index
            || source.node.tsonic.role === "hole" || place.base.kind !== "place")) report("projection-valid", site);
        }
        if (parentTerm !== null) {
          if (parentTerm.kind === "tuple") {
            const element = densePosition(projection.index, parentTerm.elements.length) ? parentTerm.elements[projection.index] : undefined;
            if (element === undefined) report("projection-valid", site);
            else projected = element.type;
          } else if (parentTerm.kind === "array" || parentTerm.kind === "fixed-array") {
            if (!Number.isSafeInteger(projection.index) || Object.is(projection.index, -0) || projection.index < 0
              || parentTerm.kind === "fixed-array" && BigInt(projection.index) >= parentTerm.extent.length) report("projection-valid", site);
            projected = parentTerm.element;
          } else report("projection-valid", site);
        }
        break;
      case "index": {
        const key = operandType(projection.operand, site);
        const source = place.base.tir.body === context.source.body ? findSourceNode(nodes, place.base.tir.node)?.node : undefined;
        if (source?.kind === "ElementAccessExpression" && "index" in source.tsonic) {
          const selected = source.tsonic.index;
          if (key !== selected.key || parent.storage !== selected.receiver
            || place.storage !== (source.tsonic.role === "value" ? selected.read : selected.write))
            report("projection-type", site);
        } else if (source?.kind === "ForOfStatement" && source.tsonic.role === "indexed") {
          if (!admitWork(meter, 1)) return result;
          const selected = source.tsonic.index;
          if (place.base.kind !== "checked" || key !== selected.key || parent.storage !== selected.receiver || place.storage !== selected.read)
            report("projection-type", site);
          const receiver = source.expression;
          if (receiver.kind === "Identifier") {
            const read = receiver.tsonic;
            if (read.role === "value" && read.resolution.kind === "local" && read.conversion.kind === "identity"
              && read.narrowing?.kind !== "narrowed") {
              const retained = retainReceiverUse(parent, selected.holding, receiver.id, read.resolution.local, site);
              if (retained === false) return result;
              projectionReceivers = retained;
            }
          }
        }
        if (projection.operand.kind === "constant") {
          const constant = densePosition(projection.operand.constant, body.constants.length) ? body.constants[projection.operand.constant] : undefined;
          if (constant !== undefined && Object.is(constant.id, projection.operand.constant) && constant.value.kind === "metadata")
            report("metadata-constant-not-materialised", site);
        }
        if (parentTerm !== null) {
          if (parentTerm.kind === "array" || parentTerm.kind === "fixed-array") projected = parentTerm.element;
          else if (parentTerm.kind !== "shape" && parentTerm.kind !== "declared" && parentTerm.kind !== "construction-reference") report("projection-valid", site);
        }
        break;
      }
      case "capture":
        if (!densePosition(projection.index, context.source.captures.length)) report("capture-location-exact", site);
        break;
      case "deref": break;
      case "refined": {
        // The place is the cell viewed at the type its node's narrowing selected.
        const node = place.base.tir.body === context.source.body ? findSourceNode(nodes, place.base.tir.node) : undefined;
        const expected = selectedType(node);
        if (expected !== null) match(place.storage, expected, "projection-type", site);
        const source = node?.node;
        if (source?.kind === "BindingElement" && source.tsonic.role === "field-binding"
          && (source.tsonic.present !== place.storage || source.tsonic.field.decision.read !== parent.storage))
          report("projection-type", site);
        if (source?.kind === "BinaryExpression" && source.tsonic.role === "short-circuit" && source.tsonic.selection.kind === "coalesce") {
          if (!admitWork(meter, 1)) return result;
          const selected = nativeCoalescingResultOf(parent.storage, place.storage,
            type => admitWork(meter, 1) ? term(type) ?? undefined : null);
          if (meter.exhausted) return result;
          if (parent.storage === place.storage || selected.kind !== "selected" || selected.disposition !== "dynamic" || selected.result !== source.tsonic.type)
            report("projection-type", site);
        }
        const payload = source?.tsonic;
        const narrowing = payload != null && "narrowing" in payload ? payload.narrowing : null;
        if (narrowing != null && narrowing.kind !== "identity") {
          const classView = narrowing.kind === "class-narrowed";
          const failure = classView ? context.selectedNativeFacts.typeTestFailure : context.selectedNativeFacts.absentAccessFailure;
          if (narrowing.source !== parent.storage || narrowing.failure !== failure)
            report("projection-type", site);
          if (source?.kind === "Identifier" && source.tsonic.role === "value") {
            if (!admitWork(meter, 1)) return result;
            const local = parent.base.kind === "local" ? body.locals[parent.base.local] : undefined;
            const resolution = source.tsonic.resolution;
            if (resolution.kind !== "local" || local?.source?.body !== resolution.local.body || local.source.local !== resolution.local.local
              || classView && local.role.kind !== "exception")
              report("projection-type", site);
          } else if (classView) report("projection-type", site);
        }
        break;
      }
    }
    if (projected !== null) match(place.storage, projected, "projection-type", site);
  }
  for (let blockPosition = 0; blockPosition < body.blocks.length; blockPosition += 1) {
    chargeWork(meter, 1);
    if (meter.exhausted) return result;
    const block = body.blocks[blockPosition];
    if (block === undefined) continue;
    for (let position = 0; position < block.statements.length; position += 1) {
      chargeWork(meter, 1);
      if (meter.exhausted) return result;
      const statement: MirStatement | undefined = block.statements[position];
      if (statement === undefined) continue;
      const site: MirViolationSite = { kind: "instruction", body: body.body, block: block.id, statement: position };
      if (statement.kind === "assign") {
        const tir = statement.tir;
        const source = tir.body === context.source.body ? findSourceNode(nodes, tir.node) : undefined;
        const value = statement.value;
        const authored = source?.node;
        let used: MirOperand | null = null;
        let actual: TyId | null;
        if (value.kind === "use") {
          used = value.operand;
          actual = useType(used, authored, site);
        } else actual = rvalueType(value, source, site);
        if (meter.exhausted) return result;
        const destination = statement.place;
        const binding = authored?.kind === "BindingElement" && authored.tsonic.role === "binding" && authored.tsonic.initializer === null
          ? authored.tsonic.declaration : null;
        if (binding !== null) {
          const operand = used?.kind === "place" ? used.place : null;
          const projected = operand !== null && densePosition(operand, body.places.length) ? body.places[operand]?.base : undefined;
          if (projected?.kind !== "place" || projected.projection.kind !== "element"
            || projected.tir.body !== tir.body || projected.tir.node !== tir.node) report("projection-valid", site);
          if (binding.kind === "local") {
            const base = densePosition(destination, body.places.length) ? body.places[destination]?.base : undefined;
            const local = base?.kind === "local" && densePosition(base.local, body.locals.length)
              ? body.locals[base.local]?.source : undefined;
            if (local?.body !== binding.local.body || local.local !== binding.local.local) report("local-storage-exact", site);
          }
        }
        const target = authored?.kind === "BinaryExpression" && authored.tsonic.role === "assignment"
          && (authored.tsonic.calculation === null || value.kind === "use")
          ? staticTarget(authored.left)
          : authored?.kind === "VariableDeclaration" && "declaration" in authored.tsonic && authored.tsonic.declaration.kind === "definition"
            ? authored.tsonic.declaration.definition : binding?.kind === "definition" ? binding.definition
              : value.kind === "use" ? staticUpdateTarget(authored) : null;
        if (meter.exhausted) return result;
        let initialize = false;
        if (authored?.kind === "Parameter" && authored.tsonic.receiverField !== undefined) {
          const paid = admitWork(meter, 3);
          if (!paid) return result;
          const field = body.places[destination]?.base;
          if (field?.kind === "place" && field.projection.kind === "initialization-field" && field.projection.placement === "formal") {
            initialize = true;
            const base = used?.kind === "place" ? body.places[used.place]?.base : undefined;
            const local = base?.kind === "local" ? body.locals[base.local] : undefined;
            const formal = authored.tsonic.local;
            if (field.tir.body !== tir.body || field.tir.node !== tir.node || formal === null
              || local?.role.kind !== "parameter" || local.source?.body !== formal.body || local.source.local !== formal.local)
              report("projection-valid", site);
          }
        }
        const expected = placeType(destination, site, target, "static-write-exact", initialize);
        if (expected !== null) match(actual, expected, "assignment-type", site);
        if (used !== null && actual !== null && Object.is(actual, expected)
          && !retainReceiverLoad(destination, used, authored, statement, block, position)) return result;
      } else if (statement.kind === "array-element") {
        result.stages = true;
        operandType(statement.operand, site);
      } else if (statement.kind === "storage-live" || statement.kind === "storage-dead") {
        const local = densePosition(statement.local, body.locals.length) ? body.locals[statement.local] : undefined;
        if (local === undefined || !Object.is(local.id, statement.local)) report("operand-resolves", site);
      } else result.stages = true;
    }
    chargeWork(meter, 1);
    if (meter.exhausted) return result;
    const site: MirViolationSite = { kind: "instruction", body: body.body, block: block.id, statement: null };
    const terminator = block.terminator;
    const sourceNode = terminator.tir.body === context.source.body ? findSourceNode(nodes, terminator.tir.node) : undefined;
    switch (terminator.kind) {
      case "goto": break;
      case "unreachable":
        if (context.source.reachesEnd === true && sourceNode?.node === context.source.root)
          report("operation-selected", site);
        break;
      case "switch":
        operandType(terminator.operand, site);
        for (const target of terminator.targets) operandType({ kind: "constant", constant: target.constant }, site);
        break;
      case "return":
        if (sourceNode?.node === context.source.root && context.source.reachesEnd !== null) {
          const completion = term(body.result);
          if (context.source.reachesEnd === false || (completion?.kind === "intrinsic" && completion.intrinsic === "void"
            ? terminator.value !== null : terminator.value?.kind !== "constant"))
            report("operation-selected", site);
          else if (terminator.value?.kind === "constant") {
            chargeWork(meter, 1);
            if (meter.exhausted) return result;
            const constant = body.constants[terminator.value.constant];
            if (constant?.value.kind !== "literal" || constant.value.value.kind !== "absence")
              report("operation-selected", site);
          }
        }
        if (terminator.value !== null) match(operandType(terminator.value, site), body.result, "assignment-type", site);
        else {
          const result = term(body.result);
          if (result !== null && !(result.kind === "intrinsic" && (result.intrinsic === "void" || result.intrinsic === "absence"))) report("assignment-type", site);
        }
        break;
      case "check": case "indexed-test": placeType(terminator.place, site); break;
      case "class-allocate": {
        chargeWork(meter, 1);
        if (meter.exhausted) return result;
        const source = sourceNode?.node;
        const plan = source?.kind === "NewExpression" ? source.tsonic.classConstruction : null;
        const actual = placeType(terminator.destination, site);
        const place = body.places[terminator.destination];
        const local = place?.base.kind === "local" ? body.locals[place.base.local] : undefined;
        if (plan === null || plan.decision.execution.kind !== "allocation"
          || actual !== plan.receiver.storage || local?.role.kind !== "temporary"
          || (plan.decision.execution.failure === "abort" ? terminator.unwind.kind !== "abort"
            : terminator.unwind.kind !== "handler" && terminator.unwind.kind !== "carry" && terminator.unwind.kind !== "escape")
          || hasAllocated(terminator.tir.node))
          report("operation-selected", site);
        break;
      }
      case "array-start":
        result.stages = true;
        placeType(terminator.place, site);
        if (terminator.range !== null) operandType(terminator.range, site);
        break;
      case "call": {
        if (savedCallResults !== null || projectedResults !== null) {
          if (!admitWork(meter, 1)) return result;
          const source = sourceNode?.node;
          if (source?.kind === "CallExpression" && (projectedResults?.has(source.id) === true || savedCallResults?.(source.id) === true)) {
            if (!admitWork(meter, 3)) return result;
            const output = terminator.destination === null ? undefined : places.get(terminator.destination);
            if (!sameAuthoredSpan(terminator.origin, source.origin) || terminator.step !== null
              || output?.direct !== true || output.root?.role.kind !== "temporary") {
              report("operation-selected", site);
            } else {
              const holder = receiverHolder(output.root.id);
              if (holder === null) return result;
              if (!admitWork(meter, returnedReceivers === null ? 3 : 2)) return result;
              const origins = returnedReceivers ??= new Set();
              if (holder.loaded !== null || origins.has(source.id)) report("operation-selected", site);
              else {
                origins.add(source.id);
                holder.loaded = { node: source.id, local: null, block, statement: null };
              }
            }
          }
        }
        if (terminator.callee.kind === "construction") {
          if (!admitWork(meter, 1)) return result;
          const plan = classConstructionOf(sourceNode?.node);
          const placement = terminator.callee.placement;
          const step = plan !== null && densePosition(placement, plan.steps.length) ? plan.steps[placement] : undefined;
          if (plan === null || step === undefined) { report("operation-selected", site); break; }
          if (step.kind === "initialize-field") {
            if (terminator.arguments.length !== 0) report("call-arguments-total", site);
            if (terminator.destination === null) report("call-destination-type", site);
            else placeType(terminator.destination, site, undefined, "static-write-exact", true);
          } else {
            const { target } = plan.decision;
            if (target.kind !== "declared") { report("operation-selected", site); break; }
            if (!signatureReference(target.signature, site)) return result;
            const signature = context.types.signatures[target.signature];
            if (signature !== undefined) callArguments(terminator, signature, target.parameters, true, site);
            if (terminator.destination !== null) report("call-destination-type", site);
          }
          const receiver = terminator.receiver;
          if (receiver?.kind !== "place") report("call-receiver-exact", site);
          else {
            match(placeType(receiver.place, site), plan.receiver.storage, "call-receiver-exact", site);
            const place = body.places[receiver.place];
            const local = place?.base.kind === "local" ? body.locals[place.base.local] : undefined;
            if (local?.role.kind !== (plan.decision.execution.kind === "allocation" ? "temporary" : "receiver"))
              report("call-receiver-exact", site);
          }
          break;
        }
        if (terminator.callee.kind === "body") {
          // The signature of an internal body is not a record of this context; operands and the destination resolve.
          for (const capture of terminator.callee.captures) {
            if (placeType(capture.place, site) === null) continue;
            const root = places.get(capture.place)?.root;
            if (root !== undefined && (root === null || root.source === null
              || root.source.body !== capture.local.body || root.source.local !== capture.local.local))
              report("capture-location-exact", site);
          }
          if (terminator.receiver !== null) operandType(terminator.receiver, site);
          if (terminator.arguments.length !== 0) report("call-arguments-total", site);
          const source = sourceNode?.node;
          if (source?.kind === "PropertyDeclaration" && source.tsonic.placement === "static") {
            if (terminator.destination === null) report("static-write-exact", site);
            else match(placeType(terminator.destination, site, source.tsonic.definition, "static-write-exact"),
              source.tsonic.storage, "call-destination-type", site);
          } else if (source?.kind === "ClassStaticBlockDeclaration") {
            if (terminator.destination !== null) report("call-destination-type", site);
          } else if (terminator.destination !== null) placeType(terminator.destination, site);
          break;
        }
        if (terminator.callee.kind === "iterator") {
          if (!admitWork(meter, 6)) return result;
          const { role, selection } = terminator.callee;
          const syntax = sourceNode?.node;
          const plan = syntax?.kind === "ForOfStatement" && syntax.tsonic.role === "iterator" ? syntax.tsonic : null;
          const calls = plan?.calls ?? null;
          if (!signatureReference(selection.signature, site) || !signatureReference(selection.endpoint.signature, site)) return result;
          const signature = context.types.signatures[selection.signature];
          let receiverType: TyId | undefined;
          if (plan !== null && typeof role !== "string") {
            if (!admitWork(meter, 5)) return result;
            const arms = plan.results;
            const ordinal = role.arm;
            if (densePosition(ordinal, arms.length)) receiverType = arms[ordinal]?.type;
          } else if (calls !== null) receiverType = role === "acquire" ? calls.receiver : context.types.signatures[calls.acquire.signature]?.result;
          if (terminator.receiver?.kind !== "place" || receiverType == null) report("call-receiver-exact", site);
          else match(operandType(terminator.receiver, site), receiverType, "call-receiver-exact", site);
          if (calls !== null) {
            if (!admitWork(meter, 3)) return result;
            if (role === "acquire" && terminator.receiver !== null) {
              const source = sourceNode?.iteratorOperand;
              if (source === undefined) report("operation-selected", site);
              else if (!verifySourceOperand(source, terminator.receiver, terminator, site)) return result;
            }
            if (role !== "acquire") {
              const location = terminator.receiver?.kind === "place" ? places.get(terminator.receiver.place) : undefined;
              if (location?.direct !== true || location.root?.role.kind !== "temporary") report("call-receiver-exact", site);
              else if (!retainExpressionUse(location.root.id, terminator.tir.node, null, site, terminator)) return result;
            }
            if (role === "acquire" || role === "next") {
              if (role === "next" && !admitWork(meter, 3)) return result;
              const location = terminator.destination === null ? undefined : places.get(terminator.destination);
              if (location?.direct !== true || location.root?.role.kind !== "temporary") report("call-receiver-exact", site);
              else {
                const holder = receiverHolder(location.root.id);
                if (holder === null || !admitWork(meter, 2)) return result;
                if (holder.loaded !== null) report("receiver-stable", site);
                else holder.loaded = { node: terminator.tir.node, local: null, block, statement: null };
              }
            }
          }
          if (signature === undefined) break;
          if (terminator.destination !== null) match(placeType(terminator.destination, site), signature.result, "call-destination-type", site);
          else if (role !== "close") report("call-destination-type", site);
          if (terminator.arguments.length !== signature.parameters.length) report("call-arguments-total", site);
          for (let index = 0; index < signature.parameters.length; index += 1) {
            if (!admitWork(meter, 2)) return result;
            const formal = signature.parameters[index];
            const argument = terminator.arguments[index];
            if (formal?.kind === "rest") {
              result.stages = true;
              if (index + 1 !== signature.parameters.length || formal.passing !== "by-value"
                || argument?.kind !== "value" || argument.passing !== "by-value" || argument.operand.kind !== "place")
                report("call-arguments-total", site);
              else match(operandType(argument.operand, site), formal.type, "argument-passing-exact", site);
            } else if (!formal?.acceptsOmission || argument?.kind !== "omitted") report("omission-admitted", site);
          }
          break;
        }
        if (terminator.callee.kind === "accessor") {
          const { endpoint, application, role } = terminator.callee;
          if (!signatureReference(endpoint.signature, site) || !signatureReference(application.signature, site)) return result;
          const signature = context.types.signatures[application.signature];
          const source = sourceNode?.node;
          const receiver = source?.kind === "PropertyAccessExpression" || source?.kind === "ElementAccessExpression"
            ? source.expression : undefined;
          const value = receiver?.tsonic;
          if (terminator.receiver?.kind !== "place" || value == null || !("convertedType" in value))
            report("call-receiver-exact", site);
          else match(operandType(terminator.receiver, site), value.convertedType, "call-receiver-exact", site);
          const argument = terminator.arguments[0];
          if (role === "setter") {
            const formal = signature?.parameters[0];
            if (terminator.arguments.length !== 1 || formal?.kind !== "required" || formal.passing !== "by-value"
              || signature?.parameters.length !== 1 || argument?.kind !== "value" || argument.passing !== "by-value")
              report("call-arguments-total", site);
            else match(operandType(argument.operand, site), formal.type, "operation-selected", site);
            if (terminator.destination !== null) report("call-destination-type", site);
          } else {
            if (signature?.parameters.length !== 0 || terminator.arguments.length !== 0) report("call-arguments-total", site);
            if (terminator.destination !== null && signature !== undefined)
              match(placeType(terminator.destination, site), signature.result, "call-destination-type", site);
          }
          break;
        }
        const decision = terminator.callee.kind === "virtual" ? terminator.callee.slot.decision : terminator.callee.resolution.decision;
        if (!signatureReference(decision.api.signature, site) || !signatureReference(decision.advertised.signature, site)
          || !signatureReference(decision.completion.signature, site)) return result;
        const signature = densePosition(decision.completion.signature, context.types.signatures.length)
          ? context.types.signatures[decision.completion.signature] : undefined;
        if (terminator.callee.kind === "indirect") {
          const operand = terminator.callee.operand;
          const actual = operandType(operand, site);
          const node = sourceNode?.node;
          const target = node?.kind === "CallExpression" ? node.expression : node?.kind === "TaggedTemplateExpression" ? node.tag : null;
          const payload = target?.tsonic;
          if (payload != null && "convertedType" in payload) match(actual, payload.convertedType, "operation-selected", site);
          let authored: Expression<TypedPhase> | null = target;
          while (authored?.kind === "ParenthesizedExpression") {
            if (!admitWork(meter, 1)) return result;
            authored = authored.expression;
          }
          if (authored?.kind === "Identifier" && authored.tsonic.role === "value" && authored.tsonic.resolution.kind === "local") {
            if (!admitWork(meter, 1)) return result;
            const expected = authored.tsonic.resolution.local;
            const place = operand.kind === "place" ? body.places[operand.place] : undefined;
            const root = operand.kind === "place" ? places.get(operand.place)?.root : undefined;
            if (root?.role.kind === "temporary" && place?.base.kind === "local") {
              if (!retainExpressionUse(root.id, authored.id, expected, site, terminator.tir.node)) return result;
            } else report("operation-selected", site);
          } else if (authored?.kind === "Identifier" && authored.tsonic.role === "value"
            && authored.tsonic.resolution.kind === "definition") {
            if (!admitWork(meter, 1)) return result;
            const stored = operand.kind === "constant" && densePosition(operand.constant, body.constants.length)
              ? body.constants[operand.constant]?.value : undefined;
            if (stored?.kind !== "definition" || stored.definition !== authored.tsonic.resolution.definition)
              report("operation-selected", site);
          } else if (authored?.kind === "CallExpression") {
            if (!admitWork(meter, 2)) return result;
            const location = operand.kind === "place" ? places.get(operand.place) : undefined;
            if (location?.direct !== true || location.root?.role.kind !== "temporary") report("operation-selected", site);
            else if (!retainExpressionUse(location.root.id, authored.id, null, site, terminator.tir.node)) return result;
          } else if (authored !== null) {
            report("operation-selected", site);
          }
        }
        if (signature !== undefined) {
          const node = sourceNode?.node;
          const applied = terminator.callee.kind === "direct" && node?.kind === "CallExpression" && "application" in node.tsonic
            && node.tsonic.application.kind === "decided" ? node.tsonic.application.decision : null;
          const bound = applied !== null && !("kind" in applied) && applied.receiver !== null && "kind" in applied.receiver ? applied.receiver : null;
          if (bound !== null) {
            if (!admitWork(meter, 3)) return result;
            const receiver = terminator.receiver;
            if (receiver?.kind !== "place") report("call-receiver-exact", site);
            else {
              match(operandType(receiver, site), bound.carrier, "call-receiver-exact", site);
              const location = places.get(receiver.place);
              const target = node?.kind === "CallExpression" ? extentReceiver(node.expression, meter) : null;
              if (node?.kind === "CallExpression" && target === null) return result;
              const expression = target?.kind === "PropertyAccessExpression" ? target.expression : null;
              const source = expression?.id === bound.node ? extentReceiver(expression, meter) : undefined;
              if (source === null) return result;
              const local = source?.kind === "Identifier" && source.tsonic.role === "value" && source.tsonic.resolution.kind === "local"
                ? source.tsonic.resolution.local : null;
              if (!location?.direct || location.root?.role.kind !== "temporary" || source === undefined || local === null && source.kind !== "CallExpression")
                report("call-receiver-exact", site);
              else if (!retainExpressionUse(location.root.id, source.id, local, site, terminator.tir.node)) return result;
            }
          } else if (terminator.callee.kind === "virtual") {
            if (terminator.receiver?.kind !== "place") report("call-receiver-exact", site);
            else {
              const slot = terminator.callee.slot;
              match(operandType(terminator.receiver, site), slot.carrier, "call-receiver-exact", site);
              if (!admitWork(meter, 1)) return result;
              let authored = findSourceNode(nodes, slot.receiver)?.node;
              while (authored?.kind === "ParenthesizedExpression") {
                if (!admitWork(meter, 1)) return result;
                authored = authored.expression;
              }
              const place = body.places[terminator.receiver.place];
              const root = places.get(terminator.receiver.place)?.root;
              if (authored?.kind === "ThisKeyword" && (place?.base.kind !== "local" || root?.role.kind !== "receiver"))
                report("call-receiver-exact", site);
              if (authored?.kind === "Identifier" && authored.tsonic.role === "value"
                && authored.tsonic.resolution.kind === "local" && root?.role.kind !== "temporary") {
                const expected = authored.tsonic.resolution.local;
                if (place?.base.kind !== "local" || root?.source?.body !== expected.body || root.source.local !== expected.local)
                  report("call-receiver-exact", site);
              }
            }
          } else if (signature.receiver === null) {
            if (terminator.receiver !== null) { operandType(terminator.receiver, site); report("call-receiver-exact", site); }
          } else if (terminator.receiver === null) report("call-receiver-exact", site);
          else match(operandType(terminator.receiver, site), signature.receiver, "call-receiver-exact", site);
          callArguments(terminator, signature, decision.parameters, sourceNode !== undefined, site);
        } else {
          if (terminator.receiver !== null) operandType(terminator.receiver, site);
          for (const argument of terminator.arguments) {
            if (argument.kind === "value") operandType(argument.operand, site);
            else if (argument.kind === "place") placeType(argument.place, site);
          }
        }
        if (!reference(decision.result, site)) return result;
        if (terminator.destination !== null) {
          const physical = terminator.callee.kind === "direct" ? terminator.callee.resolution.forwarding?.physical : undefined;
          match(placeType(terminator.destination, site), physical ?? decision.result, "call-destination-type", site);
        }
        break;
      }
      case "invoke": {
        if (!admitWork(meter, 1)) return result;
        const decision = terminator.operation.decision;
        const selected = decision.operation;
        if (selected.kind === "string-operator" && selected.operator === "+") {
          const text = nativeStringConcatenationOf(context.types, decision.operands,
            type => admitWork(meter, 1) ? context.types.terms[type] : null, work => admitWork(meter, work));
          if (meter.exhausted || !admitWork(meter, 4)) return result;
          if (text !== decision.result || decision.execution.kind !== "invocation" || decision.execution.writesStorage
            || decision.execution.failure !== (context.selectedNativeFacts.allocationFailure === "abort" ? "abort" : "unwind"))
            report("operation-selected", site);
        }
        if (selected.kind === "conversion" && selected.embedding.kind === "conversion" && selected.embedding.conversion === "numeric") {
          numeric(decision, selected, site);
          if (meter.exhausted) return result;
        }
        if (selected.kind === "floating-arithmetic" || selected.kind === "conversion" && selected.embedding.kind === "conversion"
          && (selected.embedding.conversion === "integer-to-float" || selected.embedding.conversion === "optional-integer-literal"))
          report("operation-selected", site);
        for (let position = 0; position < decision.operands.length; position += 1) {
          chargeWork(meter, 1);
          if (meter.exhausted) return result;
          const type = decision.operands[position];
          if (type !== undefined && !reference(type, site)) return result;
        }
        if (terminator.operands.length !== decision.operands.length) report("operation-selected", site);
        for (const [position, operand] of terminator.operands.entries()) {
          const actual = operandType(operand, site);
          const expected = decision.operands[position];
          if (expected !== undefined) match(actual, expected, "operation-selected", site);
        }
        if (!reference(decision.result, site)) return result;
        if (terminator.destination !== null) {
          const target = staticUpdateTarget(sourceNode?.node);
          if (meter.exhausted) return result;
          const actual = target === null ? placeType(terminator.destination, site)
            : placeType(terminator.destination, site, null, "static-write-exact");
          match(actual, decision.result, "call-destination-type", site);
        }
        break;
      }
      case "await": case "yield": case "delegate": {
        if (terminator.kind === "delegate") operandType(terminator.iterator, site);
        else {
          const operand = terminator.operand;
          const type = operand === null ? null : operandType(operand, site);
          const source = sourceNode?.suspensionOperand;
          if (source !== undefined && (operand === null) !== (source === null)) report("operation-selected", site);
          if (operand !== null && source !== undefined && source !== null) {
            if (!admitWork(meter, 2)) return result;
            const payload = source.tsonic;
            if (payload === null || !("convertedType" in payload)) report("operation-selected", site);
            else {
              match(type, payload.convertedType, "operation-selected", site);
              if (payload.conversion.kind === "identity" && payload.narrowing === null) {
                if (source.kind === "Identifier" && source.tsonic.role === "value" && source.tsonic.resolution.kind === "local") {
                  if (!admitWork(meter, 2)) return result;
                  const location = operand.kind === "place" ? places.get(operand.place) : undefined;
                  if (!location?.direct || !sameSourceLocal(location.root?.source, source.tsonic.resolution.local)) report("operation-selected", site);
                } else if (source.kind === "CallExpression") {
                  if (!admitWork(meter, 2)) return result;
                  const location = operand.kind === "place" ? places.get(operand.place) : undefined;
                  if (!location?.direct || location.root?.role.kind !== "temporary") report("operation-selected", site);
                  else if (!retainExpressionUse(location.root.id, source.id, null, site, terminator.tir.node)) return result;
                }
              }
            }
          }
        }
        const destinationType = selectedType(sourceNode);
        const actual = placeType(terminator.destination, site);
        if (destinationType !== null) match(actual, destinationType, "call-destination-type", site);
        if (terminator.kind !== "await") match(placeType(terminator.return.destination, site), context.source.completion, "call-destination-type", site);
        break;
      }
      case "throw": operandType(terminator.operand, site); break;
    }
    const checkException = (unwind: MirUnwind): void => {
      if (unwind.kind !== "handler" || unwind.exception === null) return;
      const storage = placeType(unwind.exception, site);
      if (storage !== null) {
        const selected = term(storage);
        if (selected !== null && !(selected.kind === "intrinsic" && selected.intrinsic === "unknown")) report("exception-destination-type", site);
      }
    };
    if ("unwind" in terminator) checkException(terminator.unwind);
    else if (terminator.kind === "array-start") {
      checkException(terminator.extentFailure);
      checkException(terminator.allocationFailure);
    }
  }
  let admitted: {
    readonly byLocal: Map<LocalId, number>;
    readonly byPlace: Map<PlaceId, number>;
    readonly byBlock: Map<MirBlock, Map<number, number>>;
    results: Map<MirTerminator, number> | null;
    overwritten: Map<LocalId, number> | null;
    callable: SavedCallableStorage | null;
    iteratorUses: Map<MirTerminator, number> | null;
  } | null = null;
  let callable: { readonly facts: Set<number>; readonly sites: Map<NodeId, number> } | null = null;
  if (projectionReceivers !== null) for (let position = 0; position < projectionReceivers.uses.length; position += 1) {
    if (!admitWork(meter, 1)) return result;
    const use = projectionReceivers.uses[position];
    if (use === undefined) throw new Error("A retained receiver must have its actual projection.");
    const loaded = use.holder.loaded;
    if ("iterator" in use && use.iterator.callee.kind === "iterator" && use.iterator.callee.role !== "acquire") {
      if (!admitWork(meter, 4)) return result;
      const producer = loaded?.block.terminator;
      const required = typeof use.iterator.callee.role === "string" ? "acquire" : "next";
      if (loaded?.statement !== null || producer?.kind !== "call" || producer.callee.kind !== "iterator" || producer.callee.role !== required
        || producer.destination === null || use.iterator.receiver?.kind !== "place"
        || producer.destination !== use.iterator.receiver.place || loaded.node !== use.node) {
        report("call-receiver-exact", use.site);
        continue;
      }
    }
    if (loaded === null || !Object.is(loaded.node, use.node)
      || (use.local === null ? loaded.local !== null : !sameSourceLocal(loaded.local, use.local))) {
      report("iterator" in use ? "call-receiver-exact" : "consumer" in use ? "operation-selected" : "projection-valid", use.site);
      continue;
    }
    if (admitted === null) {
      if (!admitWork(meter, 4)) return result;
      admitted = { byLocal: new Map(), byPlace: new Map(), byBlock: new Map(), results: null, overwritten: null, callable: null, iteratorUses: null };
    }
    if (!admitWork(meter, 1)) return result;
    let fact = admitted.byLocal.get(use.holder.cell);
    if (fact === undefined) {
      if (!admitWork(meter, 2)) return result;
      fact = body.locals.length + admitted.byLocal.size;
      if (loaded.statement === null) {
        if (!admitWork(meter, admitted.results === null ? 3 : 2)) return result;
        (admitted.results ??= new Map()).set(loaded.block.terminator, fact);
      } else {
        let writes = admitted.byBlock.get(loaded.block);
        if (writes === undefined) {
          if (!admitWork(meter, 2)) return result;
          writes = new Map();
          admitted.byBlock.set(loaded.block, writes);
        }
        if (!admitWork(meter, 2)) return result;
        writes.set(loaded.statement, fact);
      }
      admitted.byLocal.set(use.holder.cell, fact);
    }
    if (!admitWork(meter, 1)) return result;
    if ("iterator" in use) {
      if (!admitWork(meter, (admitted.iteratorUses === null ? 2 : 1) + (admitted.overwritten === null ? 2 : 1))) return result;
      (admitted.iteratorUses ??= new Map()).set(use.iterator, fact);
      (admitted.overwritten ??= new Map()).set(use.holder.cell, fact);
    } else if ("consumer" in use) {
      if (!admitWork(meter, callable === null ? 7 : 3)) return result;
      const owned = callable ??= { facts: new Set(), sites: new Map() };
      (admitted.overwritten ??= new Map()).set(use.holder.cell, fact);
      owned.facts.add(fact);
      if (owned.sites.has(use.consumer)) report("operation-selected", use.site);
      else owned.sites.set(use.consumer, fact);
    } else {
      if (loaded.statement === null) {
        if (!admitWork(meter, admitted.overwritten === null ? 2 : 1)) return result;
        (admitted.overwritten ??= new Map()).set(use.holder.cell, fact);
      }
      admitted.byPlace.set(use.site.place, fact);
    }
  }
  chargeWork(meter, 1);
  if (meter.exhausted) return result;
  const bodySite: MirViolationSite = { kind: "body", body: body.body };
  match(body.result, context.source.completion, "assignment-type", bodySite);
  reference(body.result, bodySite);
  if (!meter.exhausted && admitted !== null) {
    const retained = callable;
    if (retained !== null) {
      if (!admitWork(meter, 3)) return result;
      admitted.callable = {
        hasFact: fact => retained.facts.has(fact),
        requireAt: (at, consumeFact) => {
          if (at.body !== body.body) return true;
          if (!admitWork(meter, 1)) return false;
          const same = retained.sites.get(at.node);
          if (same !== undefined) consumeFact(same);
          let node = nodes.get(at.node)?.node;
          while (node !== undefined && node.parent !== null) {
            if (!admitWork(meter, 1)) return false;
            const parent: TirSyntaxOccurrence | undefined = nodes.get(node.parent)?.node;
            const saved = retained.sites.get(node.parent);
            if (saved !== undefined && parent !== undefined) {
              const expression = parent.kind === "CallExpression" ? parent.expression : parent.kind === "TaggedTemplateExpression" ? parent.tag : null;
              if (expression !== null && expression.id !== node.id) consumeFact(saved);
            }
            node = parent;
          }
          return true;
        },
      };
    }
    result.projectionReceivers = admitted;
  }
  return result;
}
