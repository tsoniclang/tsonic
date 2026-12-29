import { PairIndex } from "../../../base/identity/pair-index.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { SharedField } from "../../../core/bodies/expressions.js";
import { BindingRef, ExpressionRef, Point, type ScopeRef } from "../../../core/bodies/structure.js";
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
    NoWork,
    PassOn,
    ReleaseStorage,
    type Step,
    StepRef,
    type Work,
} from "./cleanup.js";
import {
    type Arrival,
    ArmPath,
    BreakTo,
    CatchAt,
    type Change,
    Closing,
    type Context,
    ContinueAt,
    Normal,
    type Reason,
    ReturnResult,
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

function sameReason(a: Reason, b: Reason): boolean {
    if (is<BreakTo>(a)) {
        return is<BreakTo>(b) && a.loop.position === b.loop.position;
    }
    if (is<ContinueAt>(a)) {
        return is<ContinueAt>(b) && a.loop.position === b.loop.position;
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

function sameContext(left: Context, right: Context): boolean {
    if (!sameClosing(left.closing, right.closing) || rowCount(left.waiting) !== rowCount(right.waiting)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(left.waiting); i += 1) {
        const a = rowAt(left.waiting, i);
        const b = rowAt(right.waiting, i);
        if (
            !samePoint(a.protect, b.protect) ||
            !sameReason(a.pending.reason, b.pending.reason) ||
            !sameBinding(a.pending.payload, b.pending.payload) ||
            !a.pending.mode.same(b.pending.mode) ||
            !sameArrivals(a.resume, b.resume) ||
            !sameClosing(a.closing, b.closing)
        ) {
            return false;
        }
    }
    return true;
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
        !sameArrivals(left.continuation, right.continuation) ||
        rowCount(left.crossed) !== rowCount(right.crossed) + skip ||
        rowCount(right.changes) !== 0 ||
        !sameContext(left.context, right.context)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(right.crossed); i += 1) {
        if (rowAt(left.crossed, i + skip).position !== rowAt(right.crossed, i).position) {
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
    return (
        a.site.instance === b.site.instance &&
        a.site.source === b.site.source &&
        a.site.start === b.site.start &&
        a.site.end === b.site.end &&
        (a.failure === null) === (b.failure === null) &&
        sameChanges(a.before, b.before) &&
        sameWork(a.work, b.work)
    );
}

function sameChanges(a: List<Change>, b: List<Change>): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        const left = rowAt(a, i);
        const right = rowAt(b, i);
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

// The two actions can name different copies of an outer suffix.
// Compare the entries they would actually run, including both outcomes
// of every fallible end. Never cross a local install by equating its site.
function link(pairs: mut<PairIndex>, a: StepRef | null, b: StepRef | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    if (a.plan.position !== b.plan.position) {
        return false;
    }
    if (a.position !== b.position) {
        pairs.insert(a.position, b.position, 1);
    }
    return true;
}

function sameSteps(all: Cleanup, entries: mut<PairIndex>, a: StepRef, b: StepRef): boolean {
    let pairs = new PairIndex();
    if (!link(pairs, a, b)) {
        return false;
    }
    const steps: borrow<List<Step>> = rowAt(all.generals, a.plan.position).steps;
    for (let i: uint32 = 0; i < pairs.count(); i += 1) {
        const x = rowAt(steps, pairs.leftAt(i));
        const y = rowAt(steps, pairs.rightAt(i));
        if (is<Guarded>(x)) {
            if (
                !is<Guarded>(y) ||
                !sameGuard(x.sample, y.sample) ||
                !link(pairs, x.yes, y.yes) ||
                !link(pairs, x.no, y.no)
            ) {
                return false;
            }
            continue;
        }
        if (!is<Action>(y) || !sameEnd(x, y) || !link(pairs, x.success, y.success)) {
            return false;
        }
        const left: borrow<Departure | null> = x.failure;
        const right: borrow<Departure | null> = y.failure;
        if (left !== null && right !== null) {
            if (!compatible(left, right, 0) || rowCount(left.changes) !== 0) {
                return false;
            }
            entries.insert(left.entry.position, right.entry.position, 1);
        }
    }
    return true;
}

function sameResidual(all: Cleanup, left: uint32, right: uint32): boolean {
    if (left === right) {
        return true;
    }
    let pairs = new PairIndex();
    pairs.insert(left, right, 1);
    for (let i: uint32 = 0; i < pairs.count(); i += 1) {
        const x = pairs.leftAt(i);
        const y = pairs.rightAt(i);
        if (x === y) {
            continue;
        }
        const a = rowAt(all.entries, x);
        const b = rowAt(all.entries, y);
        const u = a.start;
        const v = b.start;
        if (
            a.install !== null ||
            b.install !== null ||
            a.onFailure !== null ||
            b.onFailure !== null ||
            (a.failure === null) !== (b.failure === null) ||
            is<PassOn>(a.failure) !== is<PassOn>(b.failure) ||
            rowCount(a.sample) !== rowCount(b.sample) ||
            !sameChanges(a.changes, b.changes)
        ) {
            return false;
        }
        for (let j: uint32 = 0; j < rowCount(a.sample); j += 1) {
            if (!sameGuard(rowAt(a.sample, j), rowAt(b.sample, j))) {
                return false;
            }
        }
        if (is<StepRef>(u)) {
            if (!is<StepRef>(v) || !sameSteps(all, pairs, u, v)) {
                return false;
            }
        } else if (!is<NoWork>(u) || !is<NoWork>(v)) {
            return false;
        }
        const p = a.success;
        const q = b.success;
        if (is<EntryKey>(p)) {
            if (!is<EntryKey>(q)) {
                return false;
            }
            pairs.insert(p.position, q.position, 1);
        } else if (is<EntryKey>(q)) {
            return false;
        }
    }
    return true;
}

// A suffix can have several incoming transfers. Its last failed end must
// use the continuation of the actual path, not that of a representative.
class Residuals {
    failures: Uint32Vector;
    onward: Uint32Vector;
    sampled: Uint32Vector;

    constructor(count: uint32) {
        this.failures = zeros(count);
        this.onward = zeros(count);
        this.sampled = zeros(count);
    }

    inherit(this: mut<Residuals>, index: uint32, next: uint32, guarded: boolean): void {
        if (next !== 0) {
            const failure = this.failures.at(next - 1);
            const onward = this.onward.at(next - 1);
            if (guarded || this.sampled.at(next - 1) !== 0) {
                this.sampled.replace(index, 1);
            }
            this.failures.replace(index, failure);
            this.onward.replace(index, onward);
        }
    }

    // Record the actual residual first. A failure may enter a different
    // copy of the suffix, even at a step numbered after this one.
    accept(this: mut<Residuals>, all: Cleanup, ref: GeneralRef, retained: Uint32Vector, index: uint32): boolean {
        const plan = rowAt(all.generals, ref.position);
        const action = rowAt(plan.steps, index);
        if (!is<Action>(action) || is<Install>(action.work)) {
            return false;
        }
        const next = at(retained, action.success);
        this.inherit(index, next, false);
        const failure: borrow<Departure | null> = action.failure;
        if (failure === null) {
            return true;
        }
        const target = rowAt(all.entries, failure.entry.position);
        const start = target.start;
        const after = target.success;
        if (next === 0) {
            let onward = failure.entry.position;
            if (is<StepRef>(start) && start.plan.position === ref.position) {
                if (at(retained, start) !== 0) {
                    return false;
                }
                // All work at this crossing was physical. Its tests have
                // disappeared with it. Keep any independent changes.
                if (
                    is<EntryKey>(after) &&
                    target.install === null &&
                    rowCount(target.changes) === 0 &&
                    target.scope !== null &&
                    rowCount(failure.crossed) !== 0 &&
                    rowAt(failure.crossed, 0).position === target.scope.position
                ) {
                    onward = after.position;
                }
            }
            this.failures.replace(index, index + 1);
            this.onward.replace(index, onward);
            return true;
        }
        if (
            !is<StepRef>(start) ||
            start.plan.position !== ref.position ||
            target.scope === null ||
            rowCount(failure.crossed) === 0 ||
            rowAt(failure.crossed, 0).position !== target.scope.position ||
            rowCount(target.changes) !== 0 ||
            rowCount(failure.changes) !== 0 ||
            target.install !== null ||
            !is<EntryKey>(after)
        ) {
            return false;
        }
        if (this.failures.at(index) === 0) {
            this.failures.replace(index, index + 1);
            this.onward.replace(index, after.position);
        }
        return true;
    }

    private agrees(all: Cleanup, plan: General, index: uint32, failure: Departure): boolean {
        const last = this.failures.at(index);
        if (last === 0) {
            return true;
        }
        const final = rowAt(plan.steps, last - 1);
        if (!is<Action>(final) || final.failure === null) {
            return false;
        }
        const target = rowAt(all.entries, failure.entry.position);
        const after = target.success;
        if (!is<EntryKey>(after) || !sameResidual(all, after.position, this.onward.at(index))) {
            return false;
        }
        // A last end may itself name the empty crossing of this very
        // scope. In that case both departures still include the crossing.
        const remaining = this.onward.at(index) === final.failure.entry.position;
        const scope = target.scope;
        const crossed: borrow<List<ScopeRef>> = final.failure.crossed;
        const same = scope !== null && rowCount(crossed) !== 0 && rowAt(crossed, 0).position === scope.position;
        return compatible(failure, final.failure, remaining && !same ? 1 : 0);
    }

    check(all: Cleanup, ref: GeneralRef, retained: Uint32Vector, starts: Uint32Vector): boolean {
        const plan = rowAt(all.generals, ref.position);
        for (let i: uint32 = 0; i < rowCount(plan.steps); i += 1) {
            const action = rowAt(plan.steps, i);
            if (retained.at(i) !== i + 1 || !is<Action>(action) || action.failure === null) {
                continue;
            }
            const next = at(retained, action.success);
            if (next === 0) {
                continue;
            }
            const failure: borrow<Departure> = action.failure;
            const start = rowAt(all.entries, failure.entry.position).start;
            if (!is<StepRef>(start)) {
                return false;
            }
            const failed = at(retained, start);
            // Only tests still present on the projected suffix sample
            // again on failure. The original list includes erased tests.
            if (this.sampled.at(next - 1) !== 0) {
                return false;
            }
            if (
                failed === 0 ||
                starts.at(next - 1) === 0 ||
                starts.at(next - 1) !== starts.at(failed - 1) ||
                !this.agrees(all, plan, next - 1, failure) ||
                (next !== failed && !this.agrees(all, plan, failed - 1, failure))
            ) {
                return false;
            }
        }
        return true;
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
            residuals.inherit(i, position + 1, true);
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
    if (!residuals.check(all, ref, retained, starts)) {
        return null;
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
