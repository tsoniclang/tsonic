import { type borrow, Error, is, move } from "../../../platform/core.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
import { createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { PassingMode, TypeId } from "../../../types/rows/type-rows.js";
import type { Fault } from "../../../types/domains/operators.js";
import {
    type BindingRef,
    type BodyStamp,
    type ExpressionRef,
    type Phase,
    Point,
    type ScopeRef,
    type StatementRef,
    sameNode,
    samePoint,
} from "../../../core/bodies/structure.js";
import type { ConstantId, SymbolicValue } from "../../../core/storage/constant.js";
import type { SharedField } from "../../../core/bodies/expressions.js";
import type { BodyId, ModuleConstantId } from "../../../core/storage/key.js";
import type { SourceSite } from "../../rows/program.js";

export class Computed implements ImplicitlyCopyable {
    readonly at: ExpressionRef;
    readonly type: TypeId;
    constructor(at: ExpressionRef, type: TypeId) {
        this.at = at;
        this.type = type;
    }
}

export class SymbolicLiteral implements ImplicitlyCopyable {
    readonly value: SymbolicValue | Computed;
    private readonly serial: uint32;
    readonly install: Point | null;
    constructor(value: SymbolicValue | Computed, install: Point | null, serial: uint32) {
        this.serial = serial;
        this.value = value;
        this.install = install;
    }

    same(other: SymbolicLiteral): boolean {
        const a = this.value;
        const b = other.value;
        if (is<Computed>(a)) {
            return is<Computed>(b) && a.at.owner.serial === b.at.owner.serial && a.at.position === b.at.position;
        }
        return !is<Computed>(b) && this.serial === other.serial;
    }
}

export class FieldPath implements ImplicitlyCopyable {
    readonly index: uint32;
    readonly type: TypeId;

    constructor(index: uint32, type: TypeId) {
        this.index = index;
        this.type = type;
    }
}

export class SavedIndex implements ImplicitlyCopyable {
    readonly index: BindingRef | ConstantId | SymbolicLiteral;
    readonly type: TypeId;
    readonly bound: uint32 | null;

    constructor(index: BindingRef | ConstantId | SymbolicLiteral, type: TypeId, bound: uint32 | null) {
        this.index = index;
        this.type = type;
        this.bound = bound;
    }
}

export class ArmPath implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly templateStep: uint32 | null;

    constructor(type: TypeId, templateStep: uint32 | null) {
        this.type = type;
        this.templateStep = templateStep;
    }
}

export class Deref implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        this.type = type;
    }
}

export type Component = FieldPath | SharedField | SavedIndex | ArmPath | Deref;

export class Location {
    readonly root: BindingRef | ModuleConstantId;
    readonly path: List<Component>;

    constructor(root: BindingRef | ModuleConstantId, path: owned<List<Component>>) {
        this.root = root;
        this.path = move(path);
    }
}

export class Support {
    readonly part: List<Component>;
    readonly backing: Location;
    readonly rights: PassingMode;
    readonly last: boolean;
    readonly reborrow: boolean;

    constructor(
        part: owned<List<Component>>,
        backing: owned<Location>,
        rights: PassingMode,
        last: boolean,
        reborrow: boolean,
    ) {
        this.part = move(part);
        this.backing = move(backing);
        this.rights = rights;
        this.last = last;
        this.reborrow = reborrow;
    }
}

export class CopyValue implements ImplicitlyCopyable {}

export class MoveValue implements ImplicitlyCopyable {}

export class Lend implements ImplicitlyCopyable {}

export class SelectOnly implements ImplicitlyCopyable {}

export type Access = CopyValue | MoveValue | Lend | SelectOnly;

export class ItemDelivery implements ImplicitlyCopyable {
    readonly point: Point;
    readonly sourceUnchanged: boolean;
    readonly access: Lend | CopyValue | MoveValue;

    constructor(point: Point, sourceUnchanged: boolean, access: Lend | CopyValue | MoveValue) {
        this.point = point;
        this.sourceUnchanged = sourceUnchanged;
        this.access = access;
    }
}

export class Immediate implements ImplicitlyCopyable {}

export class Deferred implements ImplicitlyCopyable {
    readonly child: ExpressionRef;

    constructor(child: ExpressionRef) {
        this.child = child;
    }
}

export class Simultaneous {
    readonly children: List<ExpressionRef>;

    constructor(children: owned<List<ExpressionRef>>) {
        this.children = move(children);
    }
}

export type Activation = Immediate | Deferred | Simultaneous;

export class Operand implements ImplicitlyCopyable {
    readonly expression: ExpressionRef;
    readonly access: Access;
    readonly mode: PassingMode;
    readonly last: boolean;
    readonly discarded: boolean;
    constructor(expression: ExpressionRef, access: Access, mode: PassingMode, last: boolean, discarded: boolean) {
        this.expression = expression;
        this.access = access;
        this.mode = mode;
        this.last = last;
        this.discarded = discarded;
    }
}

export class StableInput implements ImplicitlyCopyable {}

export class UsePoints implements ImplicitlyCopyable {
    readonly observe: Point;
    readonly save: BindingRef | StableInput | null;
    readonly handoff: Point;
    readonly decision: Point | null;
    readonly convert: Point | null;
    constructor(
        observe: Point,
        save: BindingRef | StableInput | null,
        handoff: Point,
        decision: Point | null,
        convert: Point | null,
    ) {
        this.observe = observe;
        this.save = save;
        this.handoff = handoff;
        this.decision = decision;
        this.convert = convert;
    }
}

export class Separation implements ImplicitlyCopyable {
    readonly point: Point;
    readonly index: uint32;

    constructor(point: Point, index: uint32) {
        this.point = point;
        this.index = index;
    }
}

export class Backing {
    selectors: List<BindingRef>;
    support: List<Support>;
    separated: Separation | null;
    wholeBacking: Location | null;
    dropped: BindingRef | null;
    constructor(
        selectors: owned<List<BindingRef>>,
        support: owned<List<Support>>,
        separated: Separation | null,
        wholeBacking: owned<Location | null>,
        dropped: BindingRef | null,
    ) {
        this.selectors = move(selectors);
        this.support = move(support);
        this.separated = separated;
        this.wholeBacking = move(wholeBacking);
        this.dropped = dropped;
    }
}

export class Use {
    readonly expression: ExpressionRef;
    readonly access: Access;
    readonly mode: PassingMode;
    readonly observe: Point;
    readonly save: BindingRef | null;
    readonly sourceUnchanged: boolean;
    readonly selectors: List<BindingRef>;
    readonly support: List<Support>;
    readonly separated: Separation | null;
    readonly wholeBacking: Location | null;
    readonly activation: Activation | null;
    readonly literalLoanEscapes: boolean;
    readonly discarded: boolean;
    readonly dropped: BindingRef | null;
    readonly last: boolean;
    readonly handoff: Point;
    readonly decision: Point | null;
    readonly convert: Point | null;

    constructor(
        operand: Operand,
        points: UsePoints,
        backing: owned<Backing>,
        activation: owned<Activation | null>,
        literalLoanEscapes: boolean,
    ) {
        const emptySelectors = createList<BindingRef>();
        const emptySupport = createList<Support>();
        this.expression = operand.expression;
        this.access = operand.access;
        this.mode = operand.mode;
        this.observe = points.observe;
        const saved = points.save;
        this.sourceUnchanged = is<StableInput>(saved);
        this.save = is<StableInput>(saved) ? null : saved;
        this.selectors = move(backing.selectors);
        backing.selectors = move(emptySelectors);
        this.support = move(backing.support);
        backing.support = move(emptySupport);
        this.separated = backing.separated;
        this.wholeBacking = move(backing.wholeBacking);
        backing.wholeBacking = null;
        this.activation = move(activation);
        this.literalLoanEscapes = literalLoanEscapes;
        this.last = operand.last;
        this.discarded = operand.discarded;
        this.dropped = backing.dropped;
        this.handoff = points.handoff;
        this.decision = points.decision;
        this.convert = points.convert;
    }
}

export class Normal implements ImplicitlyCopyable {}

export class ReturnResult implements ImplicitlyCopyable {}

export class Raise implements ImplicitlyCopyable {}

export class BreakTo implements ImplicitlyCopyable {
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        this.loop = loop;
    }
}

export class ContinueAt implements ImplicitlyCopyable {
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        this.loop = loop;
    }
}

export class Closing implements ImplicitlyCopyable {}

export type Reason = Normal | ReturnResult | Raise | BreakTo | ContinueAt | Closing;

export class Pending implements ImplicitlyCopyable {
    readonly reason: Reason;
    readonly payload: BindingRef | null;
    readonly mode: PassingMode;

    constructor(reason: Reason, payload: BindingRef | null, mode: PassingMode) {
        this.reason = reason;
        this.payload = payload;
        this.mode = mode;
    }
}

export class CatchAt implements ImplicitlyCopyable {
    readonly handler: StatementRef;
    readonly error: BindingRef | null;

    constructor(handler: StatementRef, error: BindingRef | null) {
        this.handler = handler;
        this.error = error;
    }
}

export class FinalizeAt implements ImplicitlyCopyable {
    readonly body: StatementRef;

    readonly context: uint32;

    constructor(body: StatementRef, context: uint32) {
        this.body = body;
        this.context = context;
    }
}

export class Finish implements ImplicitlyCopyable {}

export type Arrival = Point | CatchAt | FinalizeAt | Finish;

export class Waiting {
    readonly protect: Point;
    readonly entry: uint32;
    readonly pending: Pending;
    readonly resume: List<Arrival>;
    readonly closing: List<Point>;

    constructor(
        protect: Point,
        entry: uint32,
        pending: Pending,
        resume: owned<List<Arrival>>,
        closing: owned<List<Point>>,
    ) {
        this.protect = protect;
        this.entry = entry;
        this.pending = pending;
        this.resume = move(resume);
        this.closing = move(closing);
    }
}

export class Context {
    readonly waiting: List<Waiting>;
    readonly closing: List<Point>;

    constructor(waiting: owned<List<Waiting>>, closing: owned<List<Point>>) {
        this.waiting = move(waiting);
        this.closing = move(closing);
    }
}

export class Guard implements ImplicitlyCopyable {
    readonly scope: ScopeRef;
    readonly position: uint32;

    constructor(scope: ScopeRef, position: uint32) {
        this.scope = scope;
        this.position = position;
    }
}

export class Change implements ImplicitlyCopyable {
    readonly guard: Guard;
    readonly value: boolean;
    readonly unless: Guard | null;

    constructor(guard: Guard, value: boolean, unless: Guard | null) {
        this.guard = guard;
        this.value = value;
        this.unless = unless;
    }
}

export class EntryKey implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        this.owner = owner;
        this.position = position;
    }
}

export class Transfer implements ImplicitlyCopyable {
    readonly entry: EntryKey;
    readonly pending: Pending;
    readonly arrival: Arrival;
    constructor(entry: EntryKey, pending: Pending, arrival: Arrival) {
        this.entry = entry;
        this.pending = pending;
        this.arrival = arrival;
    }
}

export class Departure {
    readonly entry: EntryKey;
    readonly context: Context;
    readonly pending: Pending;
    readonly crossed: List<ScopeRef>;
    readonly arrival: Arrival;
    readonly continuation: List<Arrival>;

    constructor(
        transfer: Transfer,
        context: owned<Context>,
        crossed: owned<List<ScopeRef>>,
        continuation: owned<List<Arrival>>,
    ) {
        this.entry = transfer.entry;
        this.context = move(context);
        this.pending = transfer.pending;
        this.crossed = move(crossed);
        this.arrival = transfer.arrival;
        this.continuation = move(continuation);
    }
}

export class Impossible implements ImplicitlyCopyable {}

export class Path {
    readonly transfer: Departure;
    readonly fault: SourceSite | null;

    constructor(transfer: owned<Departure>, fault: SourceSite | null) {
        this.transfer = move(transfer);
        this.fault = fault;
    }
}

export class ContinueHere implements ImplicitlyCopyable {
    readonly next: Point;

    constructor(next: Point) {
        this.next = next;
    }
}

export type Outcome = ContinueHere | Path | Impossible;

export class Completion {
    completed: Outcome | null;
    failed: Outcome | null;
    left: Outcome | null;
    completesReceiver: boolean;
    conditionalReceiver: boolean;
    constructor(
        completed: owned<Outcome | null>,
        failed: owned<Outcome | null>,
        left: owned<Outcome | null>,
        completesReceiver: boolean,
        conditionalReceiver: boolean,
    ) {
        this.completesReceiver = completesReceiver;
        this.conditionalReceiver = conditionalReceiver;
        this.completed = move(completed);
        this.failed = move(failed);
        this.left = move(left);
    }
}

export class Alternatives {
    yes: Outcome | null;
    no: Outcome | null;
    exhausted: Outcome | null;
    closed: Outcome | null;
    constructor(
        yes: owned<Outcome | null>,
        no: owned<Outcome | null>,
        exhausted: owned<Outcome | null>,
        closed: owned<Outcome | null>,
    ) {
        this.yes = move(yes);
        this.no = move(no);
        this.exhausted = move(exhausted);
        this.closed = move(closed);
    }
}

export class Outcomes {
    readonly context: Context;
    readonly completed: Outcome | null;
    readonly failed: Outcome | null;
    readonly left: Outcome | null;
    readonly yes: Outcome | null;
    readonly no: Outcome | null;
    readonly exhausted: Outcome | null;
    readonly closed: Outcome | null;
    readonly replacement: EntryKey | null;
    readonly completesReceiver: boolean;
    readonly conditionalReceiver: boolean;
    readonly delivered: TypeId | null;

    constructor(
        completion: owned<Completion>,
        alternatives: owned<Alternatives>,
        context: owned<Context>,
        replacement: EntryKey | null,
        delivered: TypeId | null,
    ) {
        this.context = move(context);
        this.completed = move(completion.completed);
        completion.completed = null;
        this.failed = move(completion.failed);
        completion.failed = null;
        this.left = move(completion.left);
        completion.left = null;
        this.yes = move(alternatives.yes);
        alternatives.yes = null;
        this.no = move(alternatives.no);
        alternatives.no = null;
        this.exhausted = move(alternatives.exhausted);
        alternatives.exhausted = null;
        this.closed = move(alternatives.closed);
        alternatives.closed = null;
        this.replacement = replacement;
        this.completesReceiver = completion.completesReceiver;
        this.conditionalReceiver = completion.conditionalReceiver;
        this.delivered = delivered;
    }
}

export class Proven implements ImplicitlyCopyable {}

export class AlwaysCheck implements ImplicitlyCopyable {}

export class TestOnly implements ImplicitlyCopyable {}

export type BoundPolicy = Proven | AlwaysCheck | TestOnly;

export class MeasuredLength implements ImplicitlyCopyable {
    readonly base: ExpressionRef;
    readonly at: Point;
    readonly binding: BindingRef;

    constructor(base: ExpressionRef, at: Point, binding: BindingRef) {
        this.base = base;
        this.at = at;
        this.binding = binding;
    }
}

export class BoundCheck {
    readonly index: Location | ConstantId | SymbolicLiteral;
    readonly length: Location | ConstantId | SymbolicLiteral | MeasuredLength;
    readonly inclusive: boolean;
    readonly policy: BoundPolicy;

    constructor(
        index: owned<Location | ConstantId | SymbolicLiteral>,
        length: owned<Location | ConstantId | SymbolicLiteral | MeasuredLength>,
        inclusive: boolean,
        policy: BoundPolicy,
    ) {
        this.index = move(index);
        this.length = move(length);
        this.inclusive = inclusive;
        this.policy = policy;
    }
}

export class FrameVacant implements ImplicitlyCopyable {
    constructor() {}
}

export class FrameOccupied implements ImplicitlyCopyable {
    constructor() {}
}

export type FrameOccupancy = FrameVacant | FrameOccupied | Guard;

export class EventProof implements ImplicitlyCopyable {
    readonly reachable: boolean;
    readonly resumesWaiting: boolean;
    readonly priorWrite: boolean;
    readonly frameOccupancy: FrameOccupancy | null;

    constructor(
        reachable: boolean,
        resumesWaiting: boolean,
        priorWrite: boolean,
        frameOccupancy: FrameOccupancy | null,
    ) {
        this.reachable = reachable;
        this.resumesWaiting = resumesWaiting;
        this.priorWrite = priorWrite;
        this.frameOccupancy = frameOccupancy;
    }
}

export class EventSite implements ImplicitlyCopyable {
    readonly point: Point;
    readonly phase: Phase;
    readonly proof: EventProof;

    readonly releaseFrom: uint32;
    constructor(point: Point, phase: Phase, proof: EventProof, releaseFrom: uint32) {
        this.point = point;
        this.phase = phase;
        this.proof = proof;
        this.releaseFrom = releaseFrom;
    }
}

function sameBinding(left: BindingRef | null, right: BindingRef | null): boolean {
    return left === null
        ? right === null
        : right !== null && left.owner.serial === right.owner.serial && left.position === right.position;
}

function sameArrival(left: Arrival, right: Arrival): boolean {
    if (is<Point>(left)) {
        return is<Point>(right) && samePoint(left, right);
    }
    if (is<CatchAt>(left)) {
        return is<CatchAt>(right) && sameNode(left.handler, right.handler) && sameBinding(left.error, right.error);
    }
    if (is<FinalizeAt>(left)) {
        return is<FinalizeAt>(right) && sameNode(left.body, right.body) && left.context === right.context;
    }
    return is<Finish>(right);
}

function sameReason(a: Reason, b: Reason): boolean {
    if (is<BreakTo>(a)) {
        return is<BreakTo>(b) && sameNode(a.loop, b.loop);
    }
    if (is<ContinueAt>(a)) {
        return is<ContinueAt>(b) && sameNode(a.loop, b.loop);
    }
    if (is<Normal>(a)) {
        return is<Normal>(b);
    }
    if (is<ReturnResult>(a)) {
        return is<ReturnResult>(b);
    }
    return is<Raise>(a) ? is<Raise>(b) : is<Closing>(b);
}

function sameClosing(left: List<Point>, right: List<Point>): boolean {
    if (rowCount(left) !== rowCount(right)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(left); i += 1) {
        if (!samePoint(rowAt(left, i), rowAt(right, i))) {
            return false;
        }
    }
    return true;
}

function sameArrivals(left: List<Arrival>, right: List<Arrival>): boolean {
    if (rowCount(left) !== rowCount(right)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(left); i += 1) {
        if (!sameArrival(rowAt(left, i), rowAt(right, i))) {
            return false;
        }
    }
    return true;
}

function samePending(left: Pending, right: Pending): boolean {
    return (
        sameReason(left.reason, right.reason) && sameBinding(left.payload, right.payload) && left.mode.same(right.mode)
    );
}

function sameContext(left: Context, right: Context): boolean {
    if (!sameClosing(left.closing, right.closing) || rowCount(left.waiting) !== rowCount(right.waiting)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(left.waiting); i += 1) {
        const a = rowAt(left.waiting, i);
        const b = rowAt(right.waiting, i);
        if (
            a.entry !== b.entry ||
            !samePoint(a.protect, b.protect) ||
            !samePending(a.pending, b.pending) ||
            !sameArrivals(a.resume, b.resume) ||
            !sameClosing(a.closing, b.closing)
        ) {
            return false;
        }
    }
    return true;
}

function sameTransfer(left: Departure, right: Departure): boolean {
    return (
        samePending(left.pending, right.pending) &&
        sameArrival(left.arrival, right.arrival) &&
        sameArrivals(left.continuation, right.continuation)
    );
}

export function sameContinuation(left: Departure, right: Departure): boolean {
    return sameTransfer(left, right) && sameContext(left.context, right.context);
}

// Equality of an inherited wait is relative to the row being executed.
// A transfer that changes that wait must name the same actual destination.
export function sameLocalTransfer(left: Departure, right: Departure, a: Context, b: Context): boolean {
    if (!sameTransfer(left, right)) {
        return false;
    }
    if (sameContext(left.context, right.context)) {
        return true;
    }
    return sameContext(left.context, a) && sameContext(right.context, b) && sameClosing(a.closing, b.closing);
}

export class Event {
    readonly point: Point;
    readonly phase: Phase;
    readonly reachable: boolean;
    readonly priorWrite: boolean;
    readonly frameOccupancy: FrameOccupancy | null;
    readonly resumesWaiting: boolean;
    readonly check: Fault | BoundCheck | null;
    readonly outcomes: Outcomes | List<Outcomes>;
    readonly separations: List<Location>;
    readonly releaseFrom: uint32;
    readonly giveTo: StatementRef | null;

    constructor(
        source: EventSite,
        check: owned<Fault | BoundCheck | null>,
        outcomes: owned<Outcomes | List<Outcomes>>,
        separations: owned<List<Location>>,
        giveTo: StatementRef | null,
    ) {
        this.point = source.point;
        this.phase = source.phase;
        this.reachable = source.proof.reachable;
        this.priorWrite = source.proof.priorWrite;
        this.frameOccupancy = source.proof.frameOccupancy;
        this.resumesWaiting = source.proof.resumesWaiting;
        this.check = move(check);
        this.outcomes = move(outcomes);
        this.separations = move(separations);
        this.releaseFrom = source.releaseFrom;
        this.giveTo = giveTo;
    }

    index(active: Context): uint32 {
        const rows: borrow<Outcomes | List<Outcomes>> = this.outcomes;
        if (is<Outcomes>(rows)) {
            return 0;
        }
        let found: uint32 | null = null;
        for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
            if (sameContext(rowAt(rows, i).context, active)) {
                if (found !== null) {
                    throw new Error("Ambiguous event context");
                }
                found = i;
            }
        }
        if (found === null) {
            throw new Error("Missing event context");
        }
        return found;
    }

    at(index: uint32): borrow<Outcomes, this> {
        if (is<Outcomes>(this.outcomes)) {
            if (index !== 0) {
                throw new Error("Event context index out of range");
            }
            return this.outcomes;
        }
        if (index >= rowCount(this.outcomes)) {
            throw new Error("Event context index out of range");
        }
        return rowAt(this.outcomes, index);
    }
}

function possibleFailure(event: Event): boolean {
    const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    if (is<Outcomes>(rows)) {
        return is<Path>(rows.failed);
    }
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        if (is<Path>(rowAt(rows, i).failed)) {
            return true;
        }
    }
    return false;
}

export class SiteCheck implements ImplicitlyCopyable {
    readonly policy: BoundPolicy | null;
    readonly fault: Fault | null;
    readonly fails: boolean;
    constructor(policy: BoundPolicy | null, fault: Fault | null, fails: boolean) {
        if (policy !== null && fault !== null) {
            throw new Error("A bound check cannot also be another fault");
        }
        this.policy = policy;
        this.fault = fault;
        this.fails = fails;
    }

    static fromEvent(event: Event): SiteCheck {
        const check: borrow<BoundCheck | Fault | null> = event.check;
        const fails = possibleFailure(event);
        if (is<BoundCheck>(check)) {
            return new SiteCheck(check.policy, null, fails);
        }
        return new SiteCheck(null, check, fails);
    }

    same(other: SiteCheck): boolean {
        if (this.fails !== other.fails) {
            return false;
        }
        const left = this.fault;
        const right = other.fault;
        if (left !== null) {
            return right !== null && left.label === right.label && left.text === right.text;
        }
        if (right !== null) {
            return false;
        }
        const a = this.policy;
        const b = other.policy;
        if (a === null) {
            return b === null;
        }
        if (is<Proven>(a)) {
            return is<Proven>(b);
        }
        if (is<TestOnly>(a)) {
            return is<TestOnly>(b);
        }
        return is<AlwaysCheck>(b);
    }
}

export class ValueDelivery implements ImplicitlyCopyable {}
export class ErrorDelivery implements ImplicitlyCopyable {}
export class RequestDelivery implements ImplicitlyCopyable {}
export class ExhaustedDelivery implements ImplicitlyCopyable {}

export type Delivery = ValueDelivery | ErrorDelivery | RequestDelivery | ExhaustedDelivery;

export class PendingValues implements ImplicitlyCopyable {
    readonly outstanding: BindingRef | null;
    readonly offer: BindingRef | null;
    constructor(outstanding: BindingRef | null, offer: BindingRef | null) {
        this.outstanding = outstanding;
        this.offer = offer;
    }
}

export class Resumption {
    readonly context: uint32;
    readonly outstanding: BindingRef | null;
    readonly offer: BindingRef | null;
    readonly live: List<BindingRef>;
    readonly support: List<Support>;
    readonly deliveries: List<Delivery>;

    constructor(
        values: PendingValues,
        context: uint32,
        live: owned<List<BindingRef>>,
        support: owned<List<Support>>,
        deliveries: owned<List<Delivery>>,
    ) {
        this.context = context;
        this.outstanding = values.outstanding;
        this.offer = values.offer;
        this.live = move(live);
        this.support = move(support);
        this.deliveries = move(deliveries);
    }
}

export class ImmediateProducer implements ImplicitlyCopyable {
    readonly call: ExpressionRef;
    readonly body: BodyId;
    readonly requiresInlineResume: boolean;

    constructor(call: ExpressionRef, body: BodyId, requiresInlineResume: boolean) {
        this.call = call;
        this.body = body;
        this.requiresInlineResume = requiresInlineResume;
    }
}

export class PausePoints implements ImplicitlyCopyable {
    readonly point: Point;
    readonly ready: Point;
    readonly pending: Point;
    readonly resume: Point;
    constructor(point: Point, ready: Point, pending: Point, resume: Point) {
        this.point = point;
        this.ready = ready;
        this.pending = pending;
        this.resume = resume;
    }
}

export class Suspension {
    readonly point: Point;
    readonly immediate: ImmediateProducer | null;
    readonly cancellable: boolean;
    readonly ready: Point;
    readonly pending: Point;
    readonly resume: Point;
    readonly cases: List<Resumption>;

    constructor(
        points: PausePoints,
        immediate: ImmediateProducer | null,
        cancellable: boolean,
        cases: owned<List<Resumption>>,
    ) {
        this.point = points.point;
        this.immediate = immediate;
        this.cancellable = cancellable;
        this.ready = points.ready;
        this.pending = points.pending;
        this.resume = points.resume;
        this.cases = move(cases);
    }
}
