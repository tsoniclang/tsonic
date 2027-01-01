/** [lld]
 * Owns: Checked body and evidence, including the tables and queries for contextual starts and per-action answers
 * Use the effect for body failure and the flag count for dense iteration. No mirrored boolean or identity run.
 * Excludes: proving them
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { Arena } from "../../base/identity/arena.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import { Table } from "../../base/identity/table.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Body } from "./body.js";
import type { ClosureId } from "../storage/key.js";
import type { FieldStep, PlaceId } from "../storage/place.js";
import type { SlotId } from "../storage/slot.js";
import type { ConstantId } from "../storage/constant.js";
import type { Block } from "../storage/block.js";
import type { ScopeId, ScopeMark } from "../storage/marks.js";
import type { OperationId, OperationRow } from "../operations/operation.js";
import type { PassingMode, TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { Pool } from "../storage/pool.js";
import {
    type Action,
    type ActionId,
    type Flag,
    type FlagChange,
    type LivePlace,
    type Release,
    type RemainingParts,
    type Replacement,
    type ReplacementId,
    type ScopeExit,
    type Frame,
    type FrameDelivery,
    type Support,
    type Answer,
    type Closing,
    type Context,
    type Route,
    type RouteId,
    type Start,
    type StartId,
    type Waiting,
} from "./release.js";
import type { Run, VerifiedPool } from "../storage/run.js";
import type { Proof } from "./ways.js";

export class ConversionDetails implements ImplicitlyCopyable {
    readonly payload: TypeId | null;
    readonly absent: boolean;
    readonly access: PassingMode;

    constructor(payload: TypeId | null, absent: boolean, access: PassingMode) {
        design();
    }
}

export class Conversion implements ImplicitlyCopyable {
    readonly from: TypeId;
    readonly to: TypeId;
    readonly possible: Run<TypeRow, VerifiedPool>;
    readonly payload: TypeId | null;
    readonly absent: boolean;
    readonly access: PassingMode;

    constructor(from: TypeId, to: TypeId, possible: Run<TypeRow, VerifiedPool>, details: ConversionDetails) {
        design();
    }
}

class UseAction implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: UseAction): boolean {
        design();
    }
}

export type { UseAction };
export const useRead = new UseAction("Read");
export const useChange = new UseAction("Change");
export const useTake = new UseAction("Take");
export const usePut = new UseAction("Put");
export const useLend = new UseAction("Lend");
export const useEnd = new UseAction("End");

export class Callee implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class Thread implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class None implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type Subject = PlaceId | SlotId | ConstantId;

export type Recipient = PlaceId | SlotId | Callee | Thread | None;

export class UseDetails implements ImplicitlyCopyable {
    readonly recipient: Recipient;
    readonly access: PassingMode;
    readonly support: Run<Support, VerifiedPool>;
    readonly until: Run<Start, VerifiedPool>;

    constructor(
        recipient: Recipient,
        access: PassingMode,
        support: Run<Support, VerifiedPool>,
        until: Run<Start, VerifiedPool>,
    ) {
        design();
    }
}

export class Use implements ImplicitlyCopyable {
    readonly site: OperationId | ActionId;
    readonly order: uint32;
    readonly action: UseAction;
    readonly subject: Subject;
    readonly recipient: Recipient;
    readonly access: PassingMode;
    readonly support: Run<Support, VerifiedPool>;
    readonly until: Run<Start, VerifiedPool>;

    constructor(site: OperationId | ActionId, order: uint32, action: UseAction, subject: Subject, details: UseDetails) {
        design();
    }
}

export class Direct implements ImplicitlyCopyable {
    readonly step: OperationId;

    constructor(step: OperationId) {
        design();
    }
}

export class Arm implements ImplicitlyCopyable {
    readonly choice: OperationId;
    readonly yes: boolean;
    readonly store: OperationId;

    constructor(choice: OperationId, yes: boolean, store: OperationId) {
        design();
    }
}

export type PrefixSource = Direct | Arm;

export class Prefix implements ImplicitlyCopyable {
    readonly step: OperationId;
    readonly sources: Run<PrefixSource, VerifiedPool>;
    readonly canGive: boolean;

    constructor(step: OperationId, sources: Run<PrefixSource, VerifiedPool>, canGive: boolean) {
        design();
    }
}

class Effect implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Effect): boolean {
        design();
    }
}

export type { Effect };
export const neverFails = new Effect("NeverFails");
export const releaseFailureOnly = new Effect("ReleaseFailureOnly");
export const writtenFailurePossible = new Effect("WrittenFailurePossible");

export class Outcome implements ImplicitlyCopyable {
    readonly reached: boolean;
    readonly fails: boolean;
    readonly completes: boolean;

    constructor(reached: boolean, fails: boolean, completes: boolean) {
        this.reached = reached;
        this.fails = fails;
        this.completes = completes;
    }
}

export class OperationFacts implements ImplicitlyCopyable {
    readonly outcome: Outcome;
    readonly starts: Run<Start, VerifiedPool>;
    readonly live: Run<LivePlace, VerifiedPool>;
    readonly continuations: Run<Waiting, VerifiedPool>;
    readonly uses: Run<Use, VerifiedPool>;

    constructor(
        outcome: Outcome,
        starts: Run<Start, VerifiedPool>,
        live: Run<LivePlace, VerifiedPool>,
        continuations: Run<Waiting, VerifiedPool>,
        uses: Run<Use, VerifiedPool>,
    ) {
        design();
    }
}

/** [lld]
 * The verifier chooses a boundary for one independent field, before the
 * access of that operation. Each listed read uses this field from there.
 * An empty read list identifies a field required only at release.
 * The root, position and read operations belong to this body only.
 */
export class FieldCut {
    readonly boundary: OperationId;
    readonly root: SlotId;
    readonly field: FieldStep;
    readonly reads: IdList<OperationRow>;

    constructor(boundary: OperationId, root: SlotId, field: FieldStep, reads: owned<IdList<OperationRow>>) {
        design();
    }
}

// The last installation at a read of storage that can change. A null write
// denotes the original value. A field store itself reads the other fields.
export class ReachingWrite implements ImplicitlyCopyable {
    readonly read: OperationId;
    readonly slot: SlotId;
    readonly write: OperationId | null;

    constructor(read: OperationId, slot: SlotId, write: OperationId | null) {
        design();
    }
}

export class FunctionEnd implements ImplicitlyCopyable {
    readonly closure: ClosureId | null;

    constructor(closure: ClosureId | null) {
        design();
    }
}

export class FunctionEnds {
    constructor() {
        design();
    }

    note(this: mut<FunctionEnds>, slot: SlotId, known: FunctionEnd): void {
        design();
    }

    at(slot: SlotId): FunctionEnd | null {
        design();
    }
}

/** [lld] A slot premise denotes the end of that whole local in this body.
 * A type premise denotes an end without a unique whole local, including
 * a component. Selection may discharge a slot premise only for this slot.
 */
export class FailureStep implements ImplicitlyCopyable {
    readonly from: uint32;
    readonly also: uint32 | OperationId | TypeId | SlotId | null;
    readonly to: uint32;

    constructor(from: uint32, also: uint32 | OperationId | TypeId | SlotId | null, to: uint32) {
        design();
    }
}

export class FailurePaths {
    readonly steps: Arena<FailureStep>;
    readonly count: uint32;

    constructor(steps: owned<Arena<FailureStep>>, count: uint32) {
        design();
    }
}

export class Facts {
    readonly effect: Effect;
    paths: FailurePaths | null;
    pool: Pool<VerifiedPool>;
    ends: FunctionEnds;
    cuts: Arena<FieldCut>;
    writes: Arena<ReachingWrite>;
    blocks: Arena<Block>;
    starts: Arena<Start>;
    routes: Arena<Route>;
    actions: Arena<Action>;
    releases: Arena<Release>;
    parts: Arena<RemainingParts>;
    replacements: Arena<Replacement>;
    flags: Arena<Flag>;
    changes: Arena<FlagChange>;
    /** [lld]
     * Sparse guard proofs. A change with key zero is never sampled.
     * A flag with key one is definitely assigned before every structural
     * read. Key two proves at most one retained write per activation.
     * Keep every verified change for ownership replay.
     */
    guardProofs: PairIndex;
    exits: Arena<ScopeExit>;
    proofs: Arena<Proof>;
    closings: Arena<Closing>;
    waiting: Arena<Waiting>;
    supports: Arena<Support>;
    saved: PairIndex;
    /** [lld]
     * Sparse map of reachable starts where the constructor receiver
     * becomes whole. Preserve whether the same install can also be
     * reached whole. Both queries read this one settled fact.
     */
    receiverCompletions: PairIndex;
    /** [lld] Writes with a prior installation on at least one settled incoming path, indexed by operation. */
    /** [lld]
     * For a write into frame storage, the replacement by operation. Join
     * prior presence across the starts of this write only. The ordinary
     * cleanup answer stays specific to its start.
     */
    frameWrites: PairIndex;
    priorWrites: PairIndex;
    /** [lld] Whole slots whose presence differs across settled entries to the same finalizer. */
    finalizerDifferences: PairIndex;
    live: Arena<LivePlace>;
    frames: Arena<Frame>;
    deliveries: Arena<FrameDelivery>;
    uses: Arena<Use>;
    conversions: Arena<Conversion>;
    prefixes: Arena<Prefix>;
    sources: Arena<PrefixSource>;
    operations: Table<OperationRow, OperationFacts>;
    boundaries: Table<ScopeMark, Run<Start, VerifiedPool>>;
    answers: Table<Start, Answer>;
    arrivals: Table<Route, Context>;
    spans: Table<Start, Run<ScopeExit, VerifiedPool>>;
    replaced: Table<Start, ReplacementId | null>;
    actionUses: Table<Action, Run<Use, VerifiedPool>>;
    conversion: Table<OperationRow, Id<Conversion> | null>;
    prefix: Table<OperationRow, Run<Prefix, VerifiedPool>>;

    constructor(effect: Effect) {
        design();
    }
}

export class Verified {
    readonly body: Body;
    readonly facts: Facts;

    constructor(body: owned<Body>, facts: owned<Facts>) {
        design();
    }

    at<T>(run: Run<T, VerifiedPool>, position: uint32): Id<T> {
        design();
    }
    block(id: Id<Block>): Block {
        design();
    }
    start(id: Id<Start>): Start {
        design();
    }
    route(id: Id<Route>): Route {
        design();
    }
    action(id: Id<Action>): Action {
        design();
    }
    release(id: Id<Release>): Release {
        design();
    }
    remaining(id: Id<RemainingParts>): RemainingParts {
        design();
    }
    replacement(id: Id<Replacement>): Replacement {
        design();
    }
    flag(id: Id<Flag>): Flag {
        design();
    }
    /** [lld]
     * For a change, can any checked path sample it? For an initial
     * value, can a read lack definite assignment at a structural join?
     * Missing evidence always answers yes.
     */
    observed(id: Id<FlagChange> | Id<Flag>): boolean {
        design();
    }
    /** [lld] A retained change can follow another in this activation, or the proof is missing. */
    rewritten(id: Id<Flag>): boolean {
        design();
    }
    change(id: Id<FlagChange>): FlagChange {
        design();
    }
    exit(id: Id<ScopeExit>): ScopeExit {
        design();
    }
    proof(id: Id<Proof>): Proof {
        design();
    }
    closing(id: Id<Closing>): Closing {
        design();
    }
    waiting(id: Id<Waiting>): Waiting {
        design();
    }
    support(id: Id<Support>): Support {
        design();
    }
    livePlace(id: Id<LivePlace>): LivePlace {
        design();
    }
    frameRow(id: Id<Frame>): Frame {
        design();
    }
    delivery(id: Id<FrameDelivery>): FrameDelivery {
        design();
    }
    use(id: Id<Use>): Use {
        design();
    }
    prefixRow(id: Id<Prefix>): Prefix {
        design();
    }
    source(id: Id<PrefixSource>): PrefixSource {
        design();
    }

    blockCount(): uint32 {
        design();
    }
    startCount(): uint32 {
        design();
    }
    routeCount(): uint32 {
        design();
    }
    actionCount(): uint32 {
        design();
    }
    releaseCount(): uint32 {
        design();
    }
    remainingCount(): uint32 {
        design();
    }
    replacementCount(): uint32 {
        design();
    }
    flagCount(): uint32 {
        design();
    }
    changeCount(): uint32 {
        design();
    }
    exitCount(): uint32 {
        design();
    }
    proofCount(): uint32 {
        design();
    }
    closingCount(): uint32 {
        design();
    }
    waitingCount(): uint32 {
        design();
    }
    supportCount(): uint32 {
        design();
    }
    livePlaceCount(): uint32 {
        design();
    }
    frameRowCount(): uint32 {
        design();
    }
    deliveryCount(): uint32 {
        design();
    }
    useCount(): uint32 {
        design();
    }
    prefixRowCount(): uint32 {
        design();
    }
    sourceCount(): uint32 {
        design();
    }

    effect(): Effect {
        design();
    }
    reached(id: OperationId): boolean {
        design();
    }
    fails(id: OperationId): boolean {
        design();
    }
    completes(id: OperationId): boolean {
        design();
    }

    starts(id: OperationId): Run<Start, VerifiedPool> {
        design();
    }
    boundaries(id: ScopeId): Run<Start, VerifiedPool> {
        design();
    }
    answer(id: StartId): Answer {
        design();
    }
    arrival(id: RouteId): Context {
        design();
    }
    exits(id: StartId): Run<ScopeExit, VerifiedPool> {
        design();
    }
    continuations(id: OperationId): Run<Waiting, VerifiedPool> {
        design();
    }
    live(id: OperationId): Run<LivePlace, VerifiedPool> {
        design();
    }
    prefix(write: OperationId): Run<Prefix, VerifiedPool> {
        design();
    }

    uses(site: OperationId | ActionId): Run<Use, VerifiedPool> {
        design();
    }

    /** [lld] A completion belongs to the checked start, including its continuation context. */
    completesReceiver(start: StartId): boolean {
        design();
    }

    /** [lld] True only for a completion with both split and already whole incoming paths. */
    conditionalReceiver(start: StartId): boolean {
        design();
    }

    /** [lld] Read the settled prior installation fact independently of the current occupant. */
    priorWrite(operation: OperationId): boolean {
        design();
    }

    /** [lld] Compare all entries of each protected operation, including normal fallthrough. */
    conditionalAtFinalizer(slot: SlotId): boolean {
        design();
    }

    replaced(start: StartId): Replacement {
        design();
    }

    conversion(widen: OperationId): Conversion {
        design();
    }

    frame(start: StartId): Frame {
        design();
    }

    request(loop: OperationId): OperationId | null {
        design();
    }

    nextReached(start: uint32): OperationId | null {
        design();
    }

    /** [lld] Count fields taken out of holders in this body. */
    cutCount(): uint32 {
        design();
    }

    /** [lld] Return a verified boundary and the exact reads of the field. */
    cut(position: uint32): borrow<FieldCut, this> {
        design();
    }

    writeCount(): uint32 {
        design();
    }
    reachingWrite(position: uint32): ReachingWrite {
        design();
    }

    end(place: PlaceId | SlotId): FunctionEnd | null {
        design();
    }
}

/** [lld] Return the subject slot or the root slot of a place, excluding constants and globals. */
export function slotOf(code: Verified, subject: Subject): SlotId | null {
    design();
}
