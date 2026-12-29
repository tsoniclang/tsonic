import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { SharedField } from "../../../core/bodies/expressions.js";
import { BindingRef, ExpressionRef, Point } from "../../../core/bodies/structure.js";
import { InstanceKey } from "../../../core/storage/key.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import {
    Action,
    type Cleanup,
    EndOffer,
    EndRange,
    EndValue,
    type General,
    type GeneralRef,
    Guarded,
    Install,
    ReleaseStorage,
    StepRef,
    type Work,
} from "./cleanup.js";
import {
    type Arrival,
    ArmPath,
    CatchAt,
    type Component,
    type Departure,
    Deref,
    EntryKey,
    FieldPath,
    FinalizeAt,
    Finish,
    type Guard,
    type Location,
    Raise,
    SavedIndex,
} from "./events.js";

export class Order {
    readonly starts: Uint32Vector;
    readonly ends: Uint32Vector;
    readonly conditions: List<Guard | null>;
    readonly failures: Uint32Vector;
    readonly onward: Uint32Vector;

    constructor(
        starts: owned<Uint32Vector>,
        ends: owned<Uint32Vector>,
        conditions: owned<List<Guard | null>>,
        failures: owned<Uint32Vector>,
        onward: owned<Uint32Vector>,
    ) {
        this.starts = move(starts);
        this.ends = move(ends);
        this.conditions = move(conditions);
        this.failures = move(failures);
        this.onward = move(onward);
    }
}

function samePoint(left: Point, right: Point): boolean {
    return (
        left.phase === right.phase &&
        (is<ExpressionRef>(left.node)
            ? is<ExpressionRef>(right.node) && left.node.position === right.node.position
            : !is<ExpressionRef>(right.node) && left.node.position === right.node.position)
    );
}

function sameBinding(left: BindingRef | null, right: BindingRef | null): boolean {
    return left === null ? right === null : right !== null && left.position === right.position;
}

function sameArrival(left: Arrival, right: Arrival): boolean {
    if (is<Point>(left)) {
        return is<Point>(right) && samePoint(left, right);
    }
    if (is<CatchAt>(left)) {
        return (
            is<CatchAt>(right) &&
            left.handler.position === right.handler.position &&
            sameBinding(left.error, right.error)
        );
    }
    if (is<FinalizeAt>(left)) {
        return is<FinalizeAt>(right) && left.body.position === right.body.position;
    }
    return is<Finish>(right);
}

// The error may change, but a different waiting context or continuation
// cannot be represented by a single ordered failure destination.
function compatible(left: Departure, right: Departure, skip: uint32): boolean {
    if (
        !is<Raise>(left.pending.reason) ||
        !is<Raise>(right.pending.reason) ||
        !sameBinding(left.pending.payload, right.pending.payload) ||
        !left.pending.mode.same(right.pending.mode) ||
        !sameArrival(left.arrival, right.arrival) ||
        rowCount(left.continuation) !== rowCount(right.continuation) ||
        rowCount(left.crossed) !== rowCount(right.crossed) + skip ||
        rowCount(right.changes) !== 0 ||
        rowCount(left.context.waiting) !== 0 ||
        rowCount(right.context.waiting) !== 0 ||
        rowCount(left.context.closing) !== rowCount(right.context.closing)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(left.continuation); i += 1) {
        if (!sameArrival(rowAt(left.continuation, i), rowAt(right.continuation, i))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(right.crossed); i += 1) {
        if (rowAt(left.crossed, i + skip).position !== rowAt(right.crossed, i).position) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(left.context.closing); i += 1) {
        if (!samePoint(rowAt(left.context.closing, i), rowAt(right.context.closing, i))) {
            return false;
        }
    }
    return true;
}

function sameGuard(a: Guard | null, b: Guard | null): boolean {
    return a === null ? b === null : b !== null && a.scope.position === b.scope.position && a.position === b.position;
}

function sameNumber(a: uint32 | null, b: uint32 | null): boolean {
    return a === null ? b === null : b !== null && a === b;
}

function component(a: Component, b: Component): boolean {
    if (is<FieldPath>(a)) {
        return is<FieldPath>(b) && a.type.same(b.type) && a.index === b.index;
    }
    if (is<ArmPath>(a)) {
        return is<ArmPath>(b) && a.type.same(b.type);
    }
    if (is<Deref>(a)) {
        return is<Deref>(b) && a.type.same(b.type);
    }
    if (is<SavedIndex>(a)) {
        if (!is<SavedIndex>(b) || !a.type.same(b.type) || !sameNumber(a.bound, b.bound)) {
            return false;
        }
        const left = a.index;
        const right = b.index;
        if (is<BindingRef>(left)) {
            return is<BindingRef>(right) && left.position === right.position;
        }
        return !is<BindingRef>(right) && left.same(right);
    }
    if (
        !is<SharedField>(b) ||
        !a.type.same(b.type) ||
        a.name !== b.name ||
        rowCount(a.members) !== rowCount(b.members)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.members); i += 1) {
        const left = rowAt(a.members, i);
        const right = rowAt(b.members, i);
        if (!left.type.same(right.type) || !sameNumber(left.field, right.field)) {
            return false;
        }
    }
    return true;
}

function sameLocation(a: Location, b: Location): boolean {
    if (rowCount(a.path) !== rowCount(b.path)) {
        return false;
    }
    const left = a.root;
    const right = b.root;
    if (is<BindingRef>(left)) {
        if (!is<BindingRef>(right) || left.position !== right.position) {
            return false;
        }
    } else if (is<BindingRef>(right) || !left.same(right)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.path); i += 1) {
        if (!component(rowAt(a.path, i), rowAt(b.path, i))) {
            return false;
        }
    }
    return true;
}

function sameWork(a: Work, b: Work): boolean {
    if (is<EndValue>(a)) {
        if (!is<EndValue>(b) || !a.type.same(b.type) || !sameLocation(a.value, b.value)) {
            return false;
        }
        const left = a.hook;
        const right = b.hook;
        if (left === null || right === null) {
            return left === null && right === null;
        }
        if (is<Id<InstanceKey>>(left)) {
            return is<Id<InstanceKey>>(right) && left.same(right);
        }
        return !is<Id<InstanceKey>>(right) && left.same(right);
    }
    if (is<EndRange>(a)) {
        return (
            is<EndRange>(b) &&
            a.source.position === b.source.position &&
            samePoint(a.bounds, b.bounds) &&
            a.element.same(b.element)
        );
    }
    if (is<EndOffer>(a)) {
        return is<EndOffer>(b) && a.value.position === b.value.position;
    }
    return is<ReleaseStorage>(a) && is<ReleaseStorage>(b) && a.binding.position === b.binding.position;
}

function sameEnd(a: Action, b: Action): boolean {
    if (
        a.site.instance !== b.site.instance ||
        a.site.source !== b.site.source ||
        a.site.start !== b.site.start ||
        a.site.end !== b.site.end ||
        (a.failure === null) !== (b.failure === null) ||
        rowCount(a.before) !== rowCount(b.before) ||
        !sameWork(a.work, b.work)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.before); i += 1) {
        const left = rowAt(a.before, i);
        const right = rowAt(b.before, i);
        if (
            !sameGuard(left.guard, right.guard) ||
            left.value !== right.value ||
            !sameGuard(left.unless, right.unless)
        ) {
            return false;
        }
    }
    return true;
}

function at(retained: Uint32Vector, ref: StepRef | null): uint32 {
    return ref === null ? 0 : retained.at(ref.position);
}

// A suffix can have several incoming transfers. Its last failed end must
// use the continuation of the actual path, not that of a representative.
class Residuals {
    failures: Uint32Vector;
    onward: Uint32Vector;

    constructor(count: uint32) {
        this.failures = zeros(count);
        this.onward = zeros(count);
    }

    inherit(this: mut<Residuals>, index: uint32, next: uint32): void {
        if (next !== 0) {
            const failure = this.failures.at(next - 1);
            const onward = this.onward.at(next - 1);
            this.failures.replace(index, failure);
            this.onward.replace(index, onward);
        }
    }

    accept(this: mut<Residuals>, all: Cleanup, ref: GeneralRef, retained: Uint32Vector, index: uint32): boolean {
        const plan = rowAt(all.generals, ref.position);
        const action = rowAt(plan.steps, index);
        if (!is<Action>(action) || is<Install>(action.work)) {
            return false;
        }
        const next = at(retained, action.success);
        this.inherit(index, next);
        const failure: borrow<Departure | null> = action.failure;
        if (failure === null) {
            return true;
        }
        const target = rowAt(all.entries, failure.entry.position);
        const start = target.start;
        if (next === 0) {
            if (is<StepRef>(start) && start.plan.position === ref.position && at(retained, start) !== 0) {
                return false;
            }
            this.failures.replace(index, index + 1);
            this.onward.replace(index, failure.entry.position);
            return true;
        }
        const after = target.success;
        if (
            !is<StepRef>(start) ||
            start.plan.position !== ref.position ||
            at(retained, start) !== next ||
            target.scope === null ||
            rowCount(failure.crossed) === 0 ||
            rowAt(failure.crossed, 0).position !== target.scope.position ||
            rowCount(target.sample) !== 0 ||
            rowCount(target.changes) !== 0 ||
            rowCount(failure.changes) !== 0 ||
            !is<EntryKey>(after)
        ) {
            return false;
        }
        const last = this.failures.at(index);
        if (last === 0) {
            this.failures.replace(index, index + 1);
            this.onward.replace(index, after.position);
            return true;
        }
        const final = rowAt(plan.steps, last - 1);
        return (
            is<Action>(final) &&
            final.failure !== null &&
            this.onward.at(index) === after.position &&
            compatible(failure, final.failure, at(retained, final.success) === 0 ? 1 : 0)
        );
    }
}

// The selected graph numbers tails first. At each distance from the end
// there can be only one action and one guard. A guarded yes arm is private
// to the test and cannot serve as an independent unguarded entry.
function arms(plan: General, retained: Uint32Vector): Uint32Vector | null {
    let inner = zeros(rowCount(plan.steps));
    for (let i: uint32 = 0; i < rowCount(plan.steps); i += 1) {
        if (retained.at(i) !== i + 1) {
            continue;
        }
        const step = rowAt(plan.steps, i);
        if (is<Guarded>(step)) {
            const yes = at(retained, step.yes);
            if (yes === 0 || yes > i) {
                return null;
            }
            const action = rowAt(plan.steps, yes - 1);
            if (!is<Action>(action) || at(retained, action.success) !== at(retained, step.no)) {
                return null;
            }
            inner.replace(yes - 1, 1);
        }
    }
    return move(inner);
}

function actionAt(plan: General, retained: Uint32Vector, i: uint32): uint32 {
    const step = rowAt(plan.steps, i);
    return is<Guarded>(step) ? at(retained, step.yes) - 1 : i;
}

function condition(plan: General, i: uint32): Guard | null {
    const step = rowAt(plan.steps, i);
    return is<Guarded>(step) ? step.sample : null;
}

export function commonOrder(all: Cleanup, ref: GeneralRef, retained: Uint32Vector): Order | null {
    const plan = rowAt(all.generals, ref.position);
    const inner = arms(plan, retained);
    if (inner === null) {
        return null;
    }
    const count = rowCount(plan.steps);
    let representatives = new Uint32Vector(count);
    let starts = zeros(count);
    let residuals = new Residuals(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (retained.at(i) !== i + 1) {
            continue;
        }
        const position = actionAt(plan, retained, i);
        const action = rowAt(plan.steps, position);
        if (!is<Action>(action)) {
            return null;
        }
        const next = at(retained, action.success);
        if (next > i || (next !== 0 && inner.at(next - 1) !== 0)) {
            return null;
        }
        if (position === i) {
            if (!residuals.accept(all, ref, retained, i)) {
                return null;
            }
        } else {
            residuals.inherit(i, position + 1);
        }
        if (inner.at(i) !== 0) {
            continue;
        }
        const depth: uint32 = next === 0 ? 0 : starts.at(next - 1);
        if (depth === representatives.count()) {
            representatives.append(i);
        } else {
            const earlier = representatives.at(depth);
            const other = rowAt(plan.steps, actionAt(plan, retained, earlier));
            if (
                !is<Action>(other) ||
                !sameEnd(action, other) ||
                !sameGuard(condition(plan, i), condition(plan, earlier))
            ) {
                return null;
            }
        }
        starts.replace(i, depth + 1);
    }
    const length = representatives.count();
    for (let i: uint32 = 0; i < count; i += 1) {
        const depth = starts.at(i);
        if (depth !== 0) {
            starts.replace(i, length - depth + 1);
        }
    }
    let ends = new Uint32Vector(length);
    let conditions = createList<Guard | null>();
    while (representatives.count() !== 0) {
        const item = representatives.pop();
        ends.append(actionAt(plan, retained, item));
        appendRow<Guard | null>(conditions, condition(plan, item));
    }
    const emptyFailures = zeros(0);
    const emptyOnward = zeros(0);
    const failures = move(residuals.failures);
    residuals.failures = move(emptyFailures);
    const onward = move(residuals.onward);
    residuals.onward = move(emptyOnward);
    return new Order(move(starts), move(ends), move(conditions), move(failures), move(onward));
}
