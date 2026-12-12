import type { InvariantFailure } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { BlockId, BodyId, DefId, LocalId, LocalRef, Origin, PlaceId, TyId } from "../ids/contract.js";
import { blockId, constId, localId, placeId } from "../ids/index.js";
import type { ArtifactBindings } from "../ir-types/contract.js";
import type { MemberSelection } from "../ir-tir/contract.js";
import type {
  MirArrayRange, MirBlock, MirBody, MirConstantValue, MirCopyOps, MirEntry, MirKeyedConstant, MirLocal, MirLocalRole, MirLocalStorageMode, MirOperand,
  MirPlace, MirPlaceBase, MirSite, MirStatement, MirTerminator, MirTryPart,
} from "../ir-mir/contract.js";
import { constantKeyOfMir, projectMirConstantOrdinals, projectMirValues } from "../ir-mir/index.js";
import type { LowerMirDeps, LowerMirLimits } from "./contract.js";

const invariant = (message: string): InvariantFailure => ({ owner: "lower-mir", query: null, origin: null, message });

export interface ReadAnchor {
  readonly kind: "read-anchor";
  statements: MirStatement[] | null;
}

interface OpenBlock {
  readonly id: BlockId;
  readonly site: MirSite;
  readonly statements: (MirStatement | ReadAnchor)[];
  tryPart: MirTryPart | null;
  protectedEntry: boolean;
  terminator: MirTerminator | null;
}

export interface OpenTryRegion {
  readonly entry: BlockId;
  readonly enclosing: MirTryPart | null;
  handler: BlockId | null;
  cleanup: BlockId | null;
}

interface OpenCatchBinding {
  readonly kind: "catch";
  readonly region: BlockId;
  readonly exception: PlaceId;
  original: boolean;
}

/** The output of one lowering while it grows. It lives for one call and is dropped when the body is assembled. */
export interface LowerState {
  readonly body: BodyId;
  readonly bindings: ArtifactBindings;
  readonly result: TyId;
  readonly limits: LowerMirLimits;
  readonly locals: MirLocal[];
  readonly places: MirPlace[];
  readonly localPlaces: Map<LocalId, PlaceId>;
  readonly staticPlaces: Map<DefId, PlaceId>;
  readonly constants: Map<string, MirKeyedConstant>;
  readonly blocks: OpenBlock[];
  readonly tryRegions: OpenTryRegion[];
  readonly entries: MirEntry[];
  tryPart: MirTryPart | null;
  catchBindings: Map<LocalId, OpenCatchBinding> | null;
  detached: boolean;
  placeChecks: { epoch: number; readonly exposed: ReadonlySet<LocalId>; readonly writes: Map<LocalId, number> } | null;
  records: number;
  /**
   * The next record would have passed the size limit. From then on every primitive answers null and records nothing,
   * and `finishBody` gives no body: the lowering ends in its one refusal and no partly recorded graph leaves it.
   */
  refused: boolean;
  current: OpenBlock | null;
}

export function createState(body: BodyId, bindings: ArtifactBindings, result: TyId, limits: LowerMirLimits): LowerState {
  return { body, bindings, result, limits, locals: [], places: [], localPlaces: new Map(), staticPlaces: new Map(), constants: new Map(), blocks: [],
    tryRegions: [], entries: [], tryPart: null, catchBindings: null, detached: false,
    placeChecks: null, records: 0, refused: false, current: null };
}

export interface PlaceCheckStamp {
  readonly local: LocalId | null;
  readonly version: number;
  readonly epoch: number | null;
}

export function placeCheckStamp(state: LowerState, exposed: ReadonlySet<LocalId>, local: LocalId | null,
  dependency: "fixed-local-extent" | "mutable-storage"): PlaceCheckStamp {
  const checks = state.placeChecks ??= { epoch: 0, exposed, writes: new Map() };
  if (local === null) return { local, version: 0, epoch: checks.epoch };
  const version = checks.writes.get(local);
  if (version === undefined) checks.writes.set(local, 0);
  return { local, version: version ?? 0, epoch: dependency === "fixed-local-extent" ? null : checks.epoch };
}

export function placeCheckAvailable(state: LowerState, stamp: PlaceCheckStamp): boolean {
  const checks = state.placeChecks;
  if (checks === null) return throwInvariant(invariant("a saved check requires its actual lowering account"));
  return (stamp.local === null || checks.writes.get(stamp.local) === stamp.version) && (stamp.epoch === null || checks.epoch === stamp.epoch);
}

function checkedCellWrite(state: LowerState, local: LocalId): void {
  const checks = state.placeChecks;
  if (checks === null) return;
  const version = checks.writes.get(local);
  if (version !== undefined) checks.writes.set(local, version + 1);
}

export function markCatchBindingChanged(state: LowerState, local: LocalId): void {
  const binding = state.catchBindings?.get(local);
  if (binding !== undefined) binding.original = false;
}

function changeCatchAtPlace(state: LowerState, place: PlaceId | null): void {
  if (state.catchBindings === null || place === null) return;
  let base = state.places[place]?.base;
  while (base?.kind === "checked" && base.projection.kind === "refined" && base.place < place) {
    place = base.place;
    base = state.places[place]?.base;
  }
  if (base?.kind === "local") markCatchBindingChanged(state, base.local);
}

function checkedPlaceWrite(state: LowerState, place: PlaceId | null): void {
  changeCatchAtPlace(state, place);
  const checks = state.placeChecks;
  if (checks === null || place === null) return;
  const base = state.places[place]?.base;
  if (base?.kind === "local") checkedCellWrite(state, base.local);
  if (base?.kind !== "local" || checks.exposed.has(base.local)) checks.epoch += 1;
}

/** One record of the graph, charged before it is allocated. False when the limit is reached: the record is not made. */
function charge(state: LowerState): boolean {
  if (state.refused) return false;
  if (state.records >= state.limits.maximumRecords) {
    state.refused = true;
    return false;
  }
  state.records += 1;
  return true;
}

/** A new local, or null when the lowering is refused. */
export function newLocal(state: LowerState, storage: TyId, role: MirLocalRole, mode: MirLocalStorageMode, source: LocalRef | null, origin: Origin): LocalId | null {
  if (!charge(state)) return null;
  const id = localId(state.locals.length);
  state.locals.push({ id, storage, role, mode, source, origin });
  return id;
}

/** A new place, or null when the lowering is refused. */
export function newPlace(state: LowerState, base: MirPlaceBase, storage: TyId, origin: Origin): PlaceId | null {
  if (!charge(state)) return null;
  return appendPlace(state, base, storage, origin);
}

function appendPlace(state: LowerState, base: MirPlaceBase, storage: TyId, origin: Origin): PlaceId {
  const id = placeId(state.places.length);
  state.places.push({ id, base, storage, origin });
  return id;
}

export function newFieldPlace(state: LowerState, place: PlaceId, member: MemberSelection, storage: TyId,
  site: MirSite, providerOf: LowerMirDeps["nativeFieldOf"]): PlaceId | null {
  if (!charge(state)) return null;
  const definition = member.decision.primary;
  const provider = definition === null ? null : providerOf?.(definition) ?? null;
  return appendPlace(state, { kind: "place", place, tir: site.tir,
    projection: { kind: "field", member, ...(provider === null ? {} : { provider }) } }, storage, site.origin);
}

/** The one place that is the local itself, or null when the lowering is refused. */
export function placeOfLocal(state: LowerState, local: LocalId): PlaceId | null {
  // After a refusal a known place is not answered either: no identity is handed to a caller of a refused lowering.
  if (state.refused) return null;
  const known = state.localPlaces.get(local);
  if (known !== undefined) return known;
  const selected = state.locals[local];
  if (selected === undefined) return throwInvariant(invariant("a place was asked for a local that does not exist"));
  const place = newPlace(state, { kind: "local", local }, selected.storage, selected.origin);
  if (place !== null) state.localPlaces.set(local, place);
  return place;
}

export function placeOfStatic(state: LowerState, definition: DefId, storage: TyId, origin: Origin): PlaceId | null {
  if (state.refused) return null;
  const known = state.staticPlaces.get(definition);
  if (known !== undefined) {
    if (state.places[known]?.storage !== storage)
      return throwInvariant(invariant("one static definition must retain one actual storage type"));
    return known;
  }
  const place = newPlace(state, { kind: "static", definition }, storage, origin);
  if (place !== null) state.staticPlaces.set(definition, place);
  return place;
}

/**
 * A constant operand, or null when the lowering is refused. Equal constants are one record; the final identities are
 * assigned when the body is assembled.
 */
export function constantOperand(state: LowerState, type: TyId, value: MirConstantValue): Extract<MirOperand, { readonly kind: "constant" }> | null {
  if (state.refused) return null;
  const key = constantKeyOfMir(type, value);
  if (key === null) return throwInvariant(invariant("a constant's bindings are not complete"));
  const known = state.constants.get(key);
  if (known !== undefined) return { kind: "constant", constant: known.id };
  if (!charge(state)) return null;
  const id = constId(state.constants.size);
  state.constants.set(key, { id, key, type, value });
  return { kind: "constant", constant: id };
}

/** A new block that nothing has entered yet, or null when the lowering is refused. A block is one record with its terminator. */
export function newBlock(state: LowerState, site: MirSite): BlockId | null {
  if (!charge(state)) return null;
  const id = blockId(state.blocks.length);
  state.blocks.push({ id, site, statements: [], tryPart: null, protectedEntry: false, terminator: null });
  return id;
}

/** Makes a block the one that receives statements. The previous block must have been terminated. */
export function enterBlock(state: LowerState, block: BlockId, part: MirTryPart | null = state.tryPart): void {
  // After a refusal nothing is entered, ended or added: the caller has one refusal to return, and a state that was
  // cut short is not a defect of the caller.
  if (state.refused) return;
  if (state.current !== null) throwInvariant(invariant("a block was entered while another block was open"));
  const selected = state.blocks[block];
  if (selected === undefined || selected.terminator !== null) return throwInvariant(invariant("a block was entered that cannot receive statements"));
  selected.tryPart = state.detached ? null : part;
  state.current = selected;
}

export function buildDetachedBlock(state: LowerState, block: BlockId, build: () => boolean): boolean {
  const current = state.current;
  const checks = state.placeChecks;
  const detached = state.detached;
  state.current = null;
  state.placeChecks = null;
  state.detached = true;
  enterBlock(state, block);
  const done = build();
  state.placeChecks = checks;
  state.detached = detached;
  if (!done) return false;
  if (state.current !== null) return throwInvariant(invariant("a detached block must be terminated before resuming its source"));
  state.current = current;
  return true;
}

export function newTryRegion(state: LowerState, entry: BlockId): OpenTryRegion | null {
  if (!charge(state)) return null;
  const region = { entry, enclosing: state.tryPart, handler: null, cleanup: null };
  state.tryRegions.push(region);
  return region;
}

export function enterTryPart(state: LowerState, region: BlockId, kind: MirTryPart["kind"], exception: PlaceId | null): MirTryPart | null {
  if (!charge(state)) return null;
  if (kind === "catch" && exception !== null) {
    const cell = state.places[exception]?.base;
    if (cell?.kind !== "local" || state.locals[cell.local]?.role.kind !== "exception")
      return throwInvariant(invariant("a bound catch part requires its actual exception cell"));
    const binding: OpenCatchBinding = { region, kind, exception, original: true };
    (state.catchBindings ??= new Map()).set(cell.local, binding);
    state.tryPart = binding;
    return binding;
  }
  const part: MirTryPart = kind === "catch" ? { region, kind, exception: null } : { region, kind };
  state.tryPart = part;
  return part;
}

export function markProtectedEntry(state: LowerState): void {
  if (state.current === null) return throwInvariant(invariant("a protected part needs an executing entry"));
  state.current.protectedEntry = true;
}

/** Reserves a saved range row for the allocation terminator. */
export function arrayRange(state: LowerState, operand: MirOperand, part: number): MirArrayRange | null {
  return charge(state) ? { operand, part } : null;
}

export function emitStatement(state: LowerState, statement: MirStatement): boolean {
  if (state.refused) return false;
  if (state.current === null) return throwInvariant(invariant("a statement was emitted with no open block"));
  if (!charge(state)) return false;
  state.current.statements.push(statement);
  if (statement.kind === "assign") checkedPlaceWrite(state, statement.place);
  else if (statement.kind === "storage-live" || statement.kind === "storage-dead") checkedCellWrite(state, statement.local);
  return true;
}

export function markRead(state: LowerState): ReadAnchor {
  if (state.current === null) return throwInvariant(invariant("a pending read has no open block"));
  const anchor: ReadAnchor = { kind: "read-anchor", statements: null };
  state.current.statements.push(anchor);
  return anchor;
}

export function emitAtRead(state: LowerState, anchor: ReadAnchor, statement: MirStatement): boolean {
  if (!charge(state)) return false;
  (anchor.statements ??= []).push(statement);
  if (statement.kind === "assign") changeCatchAtPlace(state, statement.place);
  return true;
}

export function emitBeforeTerminator(state: LowerState, block: BlockId, statement: MirStatement): boolean {
  if (state.refused) return false;
  const target = state.blocks[block];
  if (target === undefined || target.terminator === null) return throwInvariant(invariant("a dominating read needs its actual terminated split block"));
  if (!charge(state)) return false;
  target.statements.push(statement);
  if (statement.kind === "assign") changeCatchAtPlace(state, statement.place);
  return true;
}

/** Ends the open block. After it no block is open. */
export function terminate(state: LowerState, terminator: MirTerminator): void {
  if (state.refused) return;
  if (state.current === null) return throwInvariant(invariant("a terminator was emitted with no open block"));
  state.current.terminator = terminator;
  const checks = state.placeChecks;
  switch (terminator.kind) {
    case "call": case "await": case "yield": case "delegate":
      if (checks !== null) checks.epoch += 1;
      checkedPlaceWrite(state, terminator.destination);
      if (terminator.kind === "yield" || terminator.kind === "delegate") changeCatchAtPlace(state, terminator.return.destination);
      break;
    case "switch": case "absence-test": if (checks !== null) checks.epoch += 1; break;
    case "invoke":
      if (checks !== null && terminator.operation.decision.execution.kind === "invocation" &&
        terminator.operation.decision.execution.writesStorage) checks.epoch += 1;
      checkedPlaceWrite(state, terminator.destination);
      break;
    case "allocate-reference": changeCatchAtPlace(state, terminator.destination); break;
    case "interpolate": checkedPlaceWrite(state, terminator.destination); break;
    case "array-start": changeCatchAtPlace(state, terminator.place); break;
    default: break;
  }
  state.current = null;
}

export function addEntry(state: LowerState, entry: MirEntry): void {
  if (state.refused) return;
  state.entries.push(entry);
}

function copied<Value>(value: Value): { readonly kind: "copied"; readonly value: Value } {
  return { kind: "copied", value };
}

function orderEmitted<Value>(values: Value[], compare: (left: Value, right: Value) => { readonly value: number }) {
  return copied(values.sort((left, right) => compare(left, right).value));
}

const ownedEmittedRows: MirCopyOps<never, never> = {
  read: build => build(),
  record: (_fields, build) => build(),
  rows: (source, row) => copied(source.map((value, position) => row(() => value, position).value)),
  orderedRows: (source, row, compare) => orderEmitted(source.map((value, position) => row(() => value, position).value), compare),
  work: () => null,
  type: type => type,
  member: copied,
  instance: copied,
  operation: copied,
  callee: copied,
  indirectCallee: copied,
  virtualCallee: copied,
  accessorCallee: copied,
  iteratorCall: copied,
};

/**
 * Assembles the body: constants take their canonical order and every reference to a constant follows. Null when the
 * lowering was refused: what was recorded until then is not a body.
 */
export function finishBody(state: LowerState): MirBody | null {
  if (state.refused) return null;
  const image = projectMirConstantOrdinals(compare => orderEmitted([...state.constants.values()], compare), ownedEmittedRows,
    () => invariant("an operand names a constant that was never emitted")).value;
  const projection = projectMirValues(ownedEmittedRows, image.constantOf);
  const blocks: MirBlock[] = state.blocks.map(block => {
    const terminator = block.terminator ?? throwInvariant(invariant("a block was left without a terminator"));
    const statements: MirStatement[] = [];
    for (const record of block.statements) {
      if (record.kind !== "read-anchor") statements.push(projection.statement(() => record, "").value);
      else if (record.statements !== null) for (const saved of record.statements) statements.push(projection.statement(() => saved, "").value);
    }
    return { ...block.site, id: block.id, tryPart: block.tryPart, statements, terminator: projection.terminator(() => terminator, "").value };
  });
  return { body: state.body, bindings: state.bindings, entries: state.entries, locals: state.locals, constants: image.constants,
    places: state.places.map(place => ({ ...place, base: projection.placeBase(() => place.base).value })), blocks,
    tryRegions: state.tryRegions, result: state.result };
}
