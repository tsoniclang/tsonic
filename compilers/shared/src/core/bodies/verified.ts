import { Arena } from "../../base/identity/arena.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Table } from "../../base/identity/table.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    Error,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import type { Body } from "./body.js";
import { wholeSlot } from "./fillers.js";
import type { ClosureId, ClosureKey } from "../storage/key.js";
import type { FieldStep, Place, PlaceId } from "../storage/place.js";
import type { Slot, SlotId } from "../storage/slot.js";
import type { ConstantId } from "../storage/constant.js";
import type { Block } from "../storage/block.js";
import type { ScopeId, ScopeMark } from "../storage/marks.js";
import type { OperationId, OperationRow } from "../operations/operation.js";
import type { PassingMode, TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { Advance, Loop, Scope } from "../operations/control.js";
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
    Paused,
    Possible,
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
        this.payload = payload;
        this.absent = absent;
        this.access = access;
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
        this.from = from;
        this.to = to;
        this.possible = possible;
        this.payload = details.payload;
        this.absent = details.absent;
        this.access = details.access;
    }
}

class UseAction implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: UseAction): boolean {
        return this.label === other.label;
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
    constructor() {}
}

export class Thread implements ImplicitlyCopyable {
    constructor() {}
}

export class None implements ImplicitlyCopyable {
    constructor() {}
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
        this.recipient = recipient;
        this.access = access;
        this.support = support;
        this.until = until;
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
        this.site = site;
        this.order = order;
        this.action = action;
        this.subject = subject;
        this.recipient = details.recipient;
        this.access = details.access;
        this.support = details.support;
        this.until = details.until;
    }
}

export class Direct implements ImplicitlyCopyable {
    readonly step: OperationId;

    constructor(step: OperationId) {
        this.step = step;
    }
}

export class Arm implements ImplicitlyCopyable {
    readonly choice: OperationId;
    readonly yes: boolean;
    readonly store: OperationId;

    constructor(choice: OperationId, yes: boolean, store: OperationId) {
        this.choice = choice;
        this.yes = yes;
        this.store = store;
    }
}

export type PrefixSource = Direct | Arm;

export class Prefix implements ImplicitlyCopyable {
    readonly step: OperationId;
    readonly sources: Run<PrefixSource, VerifiedPool>;
    readonly canGive: boolean;

    constructor(step: OperationId, sources: Run<PrefixSource, VerifiedPool>, canGive: boolean) {
        this.step = step;
        this.sources = sources;
        this.canGive = canGive;
    }
}

class Effect implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Effect): boolean {
        return this.label === other.label;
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
        this.outcome = outcome;
        this.starts = starts;
        this.live = live;
        this.continuations = continuations;
        this.uses = uses;
    }
}

export class FieldCut {
    readonly boundary: OperationId;
    readonly root: SlotId;
    readonly field: FieldStep;
    readonly reads: IdList<OperationRow>;

    constructor(boundary: OperationId, root: SlotId, field: FieldStep, reads: owned<IdList<OperationRow>>) {
        this.boundary = boundary;
        this.root = root;
        this.field = field;
        this.reads = move(reads);
    }
}

// The last installation at a read of storage that can change. A null write
// denotes the original value. A field store itself reads the other fields.
export class ReachingWrite implements ImplicitlyCopyable {
    readonly read: OperationId;
    readonly slot: SlotId;
    readonly write: OperationId | null;

    constructor(read: OperationId, slot: SlotId, write: OperationId | null) {
        this.read = read;
        this.slot = slot;
        this.write = write;
    }
}

// The supplier of a function whose release is known not to fail. A named function has no environment.
export class FunctionEnd implements ImplicitlyCopyable {
    readonly closure: ClosureId | null;

    constructor(closure: ClosureId | null) {
        this.closure = closure;
    }
}

export class FunctionEnds {
    // Zero for no proof, one for a function without an environment, otherwise two more than the closure.
    private rows: Uint32Vector;

    constructor() {
        this.rows = new Uint32Vector(0xffff_ffff);
    }

    note(this: mut<FunctionEnds>, slot: SlotId, known: FunctionEnd): void {
        this.rows.extend(slot.position + 1);
        this.rows.replace(slot.position, known.closure === null ? 1 : known.closure.position + 2);
    }

    at(slot: SlotId): FunctionEnd | null {
        if (slot.position >= this.rows.count()) {
            return null;
        }
        const row = this.rows.at(slot.position);
        if (row === 0) {
            return null;
        }
        return new FunctionEnd(row === 1 ? null : new Id<ClosureKey>(row - 2));
    }
}

// Part 8 §5. A local implication in the proof of an escaping error.
// 0 is entry, 1 an escape. A second premise is another local fact,
// failure of an invocation, or failure of an end of a whole local or type.
export class FailureStep implements ImplicitlyCopyable {
    readonly from: uint32;
    readonly also: uint32 | OperationId | TypeId | SlotId | null;
    readonly to: uint32;

    constructor(from: uint32, also: uint32 | OperationId | TypeId | SlotId | null, to: uint32) {
        this.from = from;
        this.also = also;
        this.to = to;
    }
}

export class FailurePaths {
    readonly steps: Arena<FailureStep>;
    readonly count: uint32;

    constructor(steps: owned<Arena<FailureStep>>, count: uint32) {
        this.steps = move(steps);
        this.count = count;
    }
}

// Dense tables are indexed by the identity on the left. Every applicable
// answer must be supplied before delivery, including an empty run or an exclusion.
export class Facts {
    readonly effect: Effect;
    paths: FailurePaths | null;
    readonly fails: boolean;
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
    guardProofs: PairIndex;
    exits: Arena<ScopeExit>;
    proofs: Arena<Proof>;
    closings: Arena<Closing>;
    waiting: Arena<Waiting>;
    supports: Arena<Support>;
    // A live trace belongs to one holder at one arrival. The operation
    // and the frame both cite it. Keep its origin out of target queries.
    saved: PairIndex;
    receiverCompletions: PairIndex;
    frameWrites: PairIndex;
    priorWrites: PairIndex;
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
        this.effect = effect;
        this.paths = null;
        this.fails = !effect.same(neverFails);
        this.pool = new Pool<VerifiedPool>();
        this.ends = new FunctionEnds();
        this.cuts = new Arena<FieldCut>();
        this.writes = new Arena<ReachingWrite>();
        this.blocks = new Arena<Block>();
        this.starts = new Arena<Start>();
        this.routes = new Arena<Route>();
        this.actions = new Arena<Action>();
        this.releases = new Arena<Release>();
        this.parts = new Arena<RemainingParts>();
        this.replacements = new Arena<Replacement>();
        this.flags = new Arena<Flag>();
        this.changes = new Arena<FlagChange>();
        this.guardProofs = new PairIndex();
        this.exits = new Arena<ScopeExit>();
        this.proofs = new Arena<Proof>();
        this.closings = new Arena<Closing>();
        this.waiting = new Arena<Waiting>();
        this.supports = new Arena<Support>();
        this.saved = new PairIndex();
        this.receiverCompletions = new PairIndex();
        this.frameWrites = new PairIndex();
        this.priorWrites = new PairIndex();
        this.finalizerDifferences = new PairIndex();
        this.live = new Arena<LivePlace>();
        this.frames = new Arena<Frame>();
        this.deliveries = new Arena<FrameDelivery>();
        this.uses = new Arena<Use>();
        this.conversions = new Arena<Conversion>();
        this.prefixes = new Arena<Prefix>();
        this.sources = new Arena<PrefixSource>();
        this.operations = new Table<OperationRow, OperationFacts>();
        this.boundaries = new Table<ScopeMark, Run<Start, VerifiedPool>>();
        this.answers = new Table<Start, Answer>();
        this.arrivals = new Table<Route, Context>();
        this.spans = new Table<Start, Run<ScopeExit, VerifiedPool>>();
        this.replaced = new Table<Start, ReplacementId | null>();
        this.actionUses = new Table<Action, Run<Use, VerifiedPool>>();
        this.conversion = new Table<OperationRow, Id<Conversion> | null>();
        this.prefix = new Table<OperationRow, Run<Prefix, VerifiedPool>>();
    }
}

// Only verify creates one. Evaluation, instances and `Program` accept nothing else.
export class Verified {
    readonly body: Body;
    readonly facts: Facts;
    private readonly conditions: Run<Flag, VerifiedPool>;

    constructor(body: owned<Body>, facts: owned<Facts>) {
        this.body = move(body);
        let rows = move(facts);
        let ids = new IdList<Flag>();
        for (let i: uint32 = 0; i < rows.flags.count(); i += 1) {
            ids.append(new Id<Flag>(i));
        }
        this.conditions = rows.pool.run(ids);
        this.facts = move(rows);
    }

    at<T>(run: Run<T, VerifiedPool>, position: uint32): Id<T> {
        return this.facts.pool.at(run, position);
    }
    block(id: Id<Block>): Block {
        return this.facts.blocks.at(id);
    }
    start(id: Id<Start>): Start {
        return this.facts.starts.at(id);
    }
    route(id: Id<Route>): Route {
        return this.facts.routes.at(id);
    }
    action(id: Id<Action>): Action {
        return this.facts.actions.at(id);
    }
    release(id: Id<Release>): Release {
        return this.facts.releases.at(id);
    }
    remaining(id: Id<RemainingParts>): RemainingParts {
        return this.facts.parts.at(id);
    }
    replacement(id: Id<Replacement>): Replacement {
        return this.facts.replacements.at(id);
    }
    flag(id: Id<Flag>): Flag {
        return this.facts.flags.at(id);
    }
    observed(id: Id<FlagChange> | Id<Flag>): boolean {
        if (is<Id<Flag>>(id)) {
            return this.facts.guardProofs.lookup(id.position, 1) === null;
        }
        return this.facts.guardProofs.lookup(id.position, 0) === null;
    }
    rewritten(id: Id<Flag>): boolean {
        return this.facts.guardProofs.lookup(id.position, 2) === null;
    }
    change(id: Id<FlagChange>): FlagChange {
        return this.facts.changes.at(id);
    }
    exit(id: Id<ScopeExit>): ScopeExit {
        return this.facts.exits.at(id);
    }
    proof(id: Id<Proof>): Proof {
        return this.facts.proofs.at(id);
    }
    closing(id: Id<Closing>): Closing {
        return this.facts.closings.at(id);
    }
    waiting(id: Id<Waiting>): Waiting {
        return this.facts.waiting.at(id);
    }
    support(id: Id<Support>): Support {
        return this.facts.supports.at(id);
    }
    livePlace(id: Id<LivePlace>): LivePlace {
        return this.facts.live.at(id);
    }
    frameRow(id: Id<Frame>): Frame {
        return this.facts.frames.at(id);
    }
    delivery(id: Id<FrameDelivery>): FrameDelivery {
        return this.facts.deliveries.at(id);
    }
    use(id: Id<Use>): Use {
        return this.facts.uses.at(id);
    }
    prefixRow(id: Id<Prefix>): Prefix {
        return this.facts.prefixes.at(id);
    }
    source(id: Id<PrefixSource>): PrefixSource {
        return this.facts.sources.at(id);
    }

    blockCount(): uint32 {
        return this.facts.blocks.count();
    }
    startCount(): uint32 {
        return this.facts.starts.count();
    }
    routeCount(): uint32 {
        return this.facts.routes.count();
    }
    actionCount(): uint32 {
        return this.facts.actions.count();
    }
    releaseCount(): uint32 {
        return this.facts.releases.count();
    }
    remainingCount(): uint32 {
        return this.facts.parts.count();
    }
    replacementCount(): uint32 {
        return this.facts.replacements.count();
    }
    flagCount(): uint32 {
        return this.facts.flags.count();
    }
    changeCount(): uint32 {
        return this.facts.changes.count();
    }
    exitCount(): uint32 {
        return this.facts.exits.count();
    }
    proofCount(): uint32 {
        return this.facts.proofs.count();
    }
    closingCount(): uint32 {
        return this.facts.closings.count();
    }
    waitingCount(): uint32 {
        return this.facts.waiting.count();
    }
    supportCount(): uint32 {
        return this.facts.supports.count();
    }
    livePlaceCount(): uint32 {
        return this.facts.live.count();
    }
    frameRowCount(): uint32 {
        return this.facts.frames.count();
    }
    deliveryCount(): uint32 {
        return this.facts.deliveries.count();
    }
    useCount(): uint32 {
        return this.facts.uses.count();
    }
    prefixRowCount(): uint32 {
        return this.facts.prefixes.count();
    }
    sourceCount(): uint32 {
        return this.facts.sources.count();
    }

    effect(): Effect {
        return this.facts.effect;
    }
    flags(): Run<Flag, VerifiedPool> {
        return this.conditions;
    }
    reached(id: OperationId): boolean {
        return this.facts.operations.at(id).outcome.reached;
    }
    fails(id: OperationId): boolean {
        return this.facts.operations.at(id).outcome.fails;
    }
    completes(id: OperationId): boolean {
        return this.facts.operations.at(id).outcome.completes;
    }

    starts(id: OperationId): Run<Start, VerifiedPool> {
        return this.facts.operations.at(id).starts;
    }
    boundaries(id: ScopeId): Run<Start, VerifiedPool> {
        return this.facts.boundaries.at(id);
    }
    answer(id: StartId): Answer {
        return this.facts.answers.at(id);
    }
    arrival(id: RouteId): Context {
        return this.facts.arrivals.at(id);
    }
    exits(id: StartId): Run<ScopeExit, VerifiedPool> {
        return this.facts.spans.at(id);
    }
    continuations(id: OperationId): Run<Waiting, VerifiedPool> {
        return this.facts.operations.at(id).continuations;
    }
    live(id: OperationId): Run<LivePlace, VerifiedPool> {
        return this.facts.operations.at(id).live;
    }
    prefix(write: OperationId): Run<Prefix, VerifiedPool> {
        return this.facts.prefix.at(write);
    }

    uses(site: OperationId | ActionId): Run<Use, VerifiedPool> {
        return is<Id<Action>>(site) ? this.facts.actionUses.at(site) : this.facts.operations.at(site).uses;
    }

    completesReceiver(start: StartId): boolean {
        return this.facts.receiverCompletions.lookup(start.position, 0) !== null;
    }

    conditionalReceiver(start: StartId): boolean {
        const state = this.facts.receiverCompletions.lookup(start.position, 0);
        return state !== null && state === 2;
    }

    priorWrite(operation: OperationId): boolean {
        return this.facts.priorWrites.lookup(operation.position, 0) !== null;
    }

    conditionalAtFinalizer(slot: SlotId): boolean {
        return this.facts.finalizerDifferences.lookup(slot.position, 0) !== null;
    }

    replaced(start: StartId): Replacement {
        const id = this.facts.replaced.at(start);
        if (id === null) {
            throw new Error("No replacement for this start");
        }
        return this.facts.replacements.at(id);
    }

    conversion(widen: OperationId): Conversion {
        const id = this.facts.conversion.at(widen);
        if (id === null) {
            throw new Error("No conversion for this operation");
        }
        return this.facts.conversions.at(id);
    }

    frame(start: StartId): Frame {
        const answer = this.answer(start);
        if (!is<Possible>(answer)) {
            throw new Error("Impossible suspension");
        }
        const to = this.facts.routes.at(answer.route).to;
        if (!is<Paused>(to)) {
            throw new Error("No frame at this start");
        }
        return this.facts.frames.at(to.frame);
    }

    // The validated traversal shape starts a round scope with one request.
    request(loop: OperationId): OperationId | null {
        const op = this.body.rows.operations.at(loop).operation;
        if (!is<Loop>(op)) {
            throw new Error("Request requires a loop");
        }
        if (op.body.count === 0) {
            return null;
        }
        const round = this.body.rows.operations.at(this.body.rows.operation(op.body, 0)).operation;
        if (!is<Scope>(round) || round.body.count === 0) {
            return null;
        }
        const id = this.body.rows.operation(round.body, 0);
        return is<Advance>(this.body.rows.operations.at(id).operation) ? id : null;
    }

    // The first reached row at or after start. A call that never returns is still reached.
    nextReached(start: uint32): OperationId | null {
        for (let position = start; position < this.facts.operations.count(); position += 1) {
            const id = new Id<OperationRow>(position);
            if (this.reached(id)) {
                return id;
            }
        }
        return null;
    }

    cutCount(): uint32 {
        return this.facts.cuts.count();
    }

    cut(position: uint32): borrow<FieldCut, this> {
        return this.facts.cuts.at(new Id<FieldCut>(position));
    }

    writeCount(): uint32 {
        return this.facts.writes.count();
    }
    reachingWrite(position: uint32): ReachingWrite {
        return this.facts.writes.at(new Id<ReachingWrite>(position));
    }

    // A field, an element or a place behind a loan has no proof for the whole slot.
    end(place: PlaceId | SlotId): FunctionEnd | null {
        const slot = is<Id<Slot>>(place) ? place : wholeSlot(this.body.rows, place);
        return slot === null ? null : this.facts.ends.at(slot);
    }
}

export function slotOf(code: Verified, subject: Subject): SlotId | null {
    if (is<Id<Slot>>(subject)) {
        return subject;
    }
    if (is<Id<Place>>(subject)) {
        const root = code.body.place(subject).root;
        if (is<Id<Slot>>(root)) {
            return root;
        }
    }
    return null;
}
