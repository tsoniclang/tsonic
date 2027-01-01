import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { type ScopeRef, type Point, Enter } from "../../../core/bodies/structure.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import {
    Action,
    type Cleanup,
    compatible,
    type General,
    type GeneralRef,
    Guarded,
    Install,
    type Ordered,
    sameChanges,
    sameSite,
    sameWork,
    sameEnd,
    sameGuard,
    sameResidual,
    StepRef,
} from "./cleanup.js";
import { points } from "./correspondence.js";
import { type Departure, EntryKey, type Guard } from "./events.js";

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

function at(retained: Uint32Vector, ref: StepRef | null): uint32 {
    return ref === null ? 0 : retained.at(ref.position);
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

function active(a: Enter | Point | null, b: Enter | Point | null): boolean {
    if (is<Enter>(a) || is<Enter>(b)) {
        return is<Enter>(a) && is<Enter>(b);
    }
    return points(a, b);
}

export function sameOrdered(a: Ordered, b: Ordered): boolean {
    if (rowCount(a.ends) !== rowCount(b.ends)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.ends); i += 1) {
        const x = rowAt(a.ends, i);
        const y = rowAt(b.ends, i);
        if (
            x.fails !== y.fails ||
            !sameSite(x.site, y.site) ||
            !active(x.activeFrom, y.activeFrom) ||
            !sameGuard(x.condition, y.condition) ||
            !sameChanges(x.before, y.before) ||
            !sameWork(x.work, y.work, true)
        ) {
            return false;
        }
    }
    return true;
}
