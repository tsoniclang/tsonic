import type { ImplicitlyCopyable } from "@platform/core";
import { base, whole } from "@program/reads/slot-access";
import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import {
    type ActionId,
    ByFlag,
    EndRemaining,
    FirstStore,
    IfReady,
    Install,
    Lose,
    Range,
    Release,
    RunEnd,
    Select,
    Whole,
    CallerError,
    Closer,
    type Destination,
    Finalizer,
    Handler,
    Possible,
    type RouteId,
    Stop,
    type Start,
    type StartId,
} from "@core/bodies/release";
import { ClosingBody, Raising, Value } from "@core/bodies/ways";
import type { ScopeId } from "@core/storage/marks";
import { Call } from "@core/operations/call";
import { call } from "../operations/call.js";
import { emitValue } from "../slots/placement.js";
import { Write } from "@core/operations/transfer";
import { Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { IfFlag, IfReleaseFailed, Propagate, RememberFailure } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";
import { placeValue } from "../values/place.js";
import { transfer } from "../operations/transfer.js";
import { depart } from "../control/finalizer.js";
import { selectCases } from "../control/scope.js";
import { on } from "./flags.js";
import { Steps, stepRelease, plainWrapper } from "./step.js";

export function releaseIssue(plan: Plan): string | null {
    for (let i: uint32 = 0; i < plan.code.releaseCount(); i += 1) {
        const step = plan.code.release(new Id<Release>(i));
        if (placeValue(plan.shapes, plan.code.body, step.place) === null) {
            return "cleanup of a projected or captured place";
        }
    }
    return null;
}

function remaining(plan: Plan, work: EndRemaining, routine: mut<Routine>): void {
    const parts = plan.code.remaining(work.parts);
    const live = parts.live;
    const rows: borrow<Body> = plan.code.body;
    if (is<Whole>(live)) {
        const type = rows.slot(parts.source).type;
        const steps = new Steps(plan.shapes, plan.releasing);
        stepRelease(steps, type, new Reference(parts.source.position), routine, null);
    } else {
        const op = rows.row(live.bounds).operation;
        if (!is<Call>(op)) {
            throw new Error("Range needs a collection call");
        }
        const target = plan.shapes.selected.index.target(routine.method, live.bounds, op);
        let step = call(plan.shapes, rows, op, target, routine, plan.choices, plan.test);
        if (step === null) {
            throw new Error("Missing detached collection operation");
        }
        step.collect = routine.collecting;
        emitValue(plan, live.bounds, routine, move(step));
    }
}

// Use the same physical duties for region selection and action emission.
export function performs(plan: Plan, id: ActionId, routine: Routine): boolean {
    const work = plan.code.action(id).work;
    // Detach and mutation share one instruction even for plain elements.
    if (is<EndRemaining>(work) && is<Range>(plan.code.remaining(work.parts).live)) {
        return true;
    }
    if (!plan.projection.work(id)) {
        return false;
    }
    if (!is<RunEnd>(work) || plan.projection.fails(id)) {
        return true;
    }
    const step = plan.code.release(work.step);
    if (is<IfReady>(step.when) || plainWrapper(plan.shapes, step.type)) {
        return false;
    }
    const root = base(plan.code.body, step.place);
    if (root !== null && routine.lent.contains(root.position)) {
        return false;
    }
    const slot = whole(plan.code.body, step.place);
    if (slot === null) {
        return true;
    }
    const home = routine.slots[slot.position].type;
    return home.listForm.isEmpty() && !home.plainCollection();
}

function workAt(plan: Plan, id: ActionId, replace: StartId | null, routine: mut<Routine>): void {
    const work = plan.code.action(id).work;
    const steps = new Steps(plan.shapes, plan.releasing);
    if (is<RunEnd>(work)) {
        const step = plan.code.release(work.step);
        // The ready home and the consumer compete for one offer in the runtime.
        if (is<IfReady>(step.when)) {
            return;
        }
        const place = placeValue(plan.shapes, plan.code.body, step.place);
        if (place === null) {
            throw new Error("A release needs an address");
        }
        if (!place.constant && routine.lent.contains(place.slot)) {
            return;
        }
        stepRelease(steps, step.type, place, routine, null);
    } else if (is<EndRemaining>(work)) {
        remaining(plan, work, routine);
    } else if (is<Lose>(work)) {
        const result = work.result;
        if (is<Value>(result) && result.mode.owned()) {
            stepRelease(steps, result.type, new Reference(result.slot.position), routine, null);
        }
    } else if (is<Install>(work)) {
        if (plan.placement.stores.contains(work.write.position)) {
            return;
        }
        if (plan.prefixes.install(plan.shapes, plan.code, work, routine)) {
            return;
        }
        const write = plan.code.body.row(work.write).operation;
        if (!is<Write>(write)) {
            throw new Error("Install must name a write");
        }
        let item = transfer(plan.shapes, plan.code, work.write, write, null);
        if (item === null) {
            throw new Error("Missing installation address");
        }
        if (replace !== null && is<FirstStore>(plan.code.replaced(replace))) {
            item.install = false;
        }
        routine.add(move(item));
    } else {
        throw new Error("Select needs two action arms");
    }
}

// The closed edge may have entered a new close before the failed end.
// Use the start bound to this action's actual failure route.
function failure(plan: Plan, id: ActionId): StartId {
    const start = plan.failures.get(id.position);
    if (start === null) {
        throw new Error("Missing failure start for an active end");
    }
    return start;
}

function routeOf(plan: Plan, start: StartId): RouteId {
    const answer = plan.code.answer(start);
    if (!is<Possible>(answer)) {
        throw new Error("Impossible failure of an end");
    }
    return answer.route;
}

// The current finally cannot run again. The next outer one will run
// while Propagate unwinds. Keep its suffix in that handler alone.
function protectedTail(plan: Plan, start: StartId, handler: ScopeId | null): ActionId | null {
    const exits = plan.code.exits(start);
    for (let i: uint32 = 0; i < exits.count; i += 1) {
        const exit = plan.code.exit(plan.code.at(exits, i));
        if (handler !== null && exit.scope.same(handler)) {
            continue;
        }
        if (plan.projection.region(exit.scope) !== null) {
            return exit.first;
        }
    }
    return null;
}

function same<T>(a: Id<T> | null, b: Id<T> | null): boolean {
    return a === null ? b === null : b !== null && a.same(b);
}

function destination(a: Destination, b: Destination): boolean {
    if (is<Handler>(a)) {
        return is<Handler>(b) && a.protect.same(b.protect) && a.error.same(b.error);
    }
    if (is<Finalizer>(a)) {
        return is<Finalizer>(b) && a.waiting.same(b.waiting);
    }
    if (is<CallerError>(a)) {
        return is<CallerError>(b) && a.error.same(b.error);
    }
    if (is<Closer>(a)) {
        return is<Closer>(b) && same(a.error, b.error);
    }
    return is<Stop>(a) && is<Stop>(b);
}

function agrees(plan: Plan, first: StartId, next: StartId): boolean {
    const a = plan.code.start(first);
    const b = plan.code.start(next);
    if (!same(a.waiting, b.waiting) || !same(a.closing, b.closing)) {
        return false;
    }
    const left = routeOf(plan, first);
    const right = routeOf(plan, next);
    const x = plan.code.arrival(left);
    const y = plan.code.arrival(right);
    if (!same(x.waiting, y.waiting) || !same(x.closing, y.closing)) {
        return false;
    }
    const l = plan.code.route(left);
    const r = plan.code.route(right);
    if (!destination(l.to, r.to)) {
        return false;
    }
    const one = l.reason;
    const two = r.reason;
    if (is<Raising>(one)) {
        return is<Raising>(two) && one.error.same(two.error);
    }
    return is<ClosingBody>(one) && is<ClosingBody>(two) && same(one.error, two.error);
}

class Suffix implements ImplicitlyCopyable {
    readonly first: ActionId;
    readonly failed: StartId;
    readonly separate: boolean;
    constructor(first: ActionId, failed: StartId, separate: boolean) {
        this.first = first;
        this.failed = failed;
        this.separate = separate;
    }
}

// A match must hold through the whole remaining interval. A different
// successor or an intervening installation leaves only the later suffix.
function common(plan: Plan, handler: ScopeId | null, first: ActionId | null, after: ActionId | null): Suffix | null {
    let suffix: Suffix | null = null;
    for (let id = first; id !== null && !same(id, after); id = plan.code.action(id).then) {
        const action = plan.code.action(id);
        if (!is<RunEnd | EndRemaining>(action.work)) {
            suffix = null;
            continue;
        }
        if (!plan.projection.fails(id)) {
            continue;
        }
        const at = failure(plan, id);
        if (
            !same(action.then, plan.code.route(routeOf(plan, at)).first) ||
            !same(after, protectedTail(plan, at, handler))
        ) {
            suffix = null;
            continue;
        }
        const changes = plan.projection.changes(at).count() !== 0;
        const exits = plan.code.exits(at);
        let separate = changes;
        for (let i: uint32 = 0; i < exits.count; i += 1) {
            const scope = plan.code.exit(plan.code.at(exits, i)).scope;
            if (handler === null || !scope.same(handler)) {
                separate = true;
            }
        }
        if (suffix === null || !agrees(plan, suffix.failed, at)) {
            suffix = new Suffix(id, at, separate);
        } else if (separate && !suffix.separate) {
            suffix = new Suffix(suffix.first, suffix.failed, true);
        }
    }
    return suffix;
}

function failedEnd(
    plan: Plan,
    handler: ScopeId | null,
    at: StartId,
    suffix: Suffix | null,
    routine: mut<Routine>,
): void {
    routine.fallible = true;
    if (suffix !== null) {
        if (!suffix.separate) {
            return;
        }
        routine.savesFailure = true;
        routine.conditional(new RememberFailure());
    } else {
        routine.conditional(new IfReleaseFailed(at.position, false));
    }
    on(plan, at, routine);
    selectCases(plan, at, routine, handler);
    if (suffix === null) {
        const route = routeOf(plan, at);
        depart(plan.code, route, false, routine);
        release(plan, handler, plan.code.route(route).first, protectedTail(plan, at, handler), routine);
        routine.add(new Propagate(at.position));
    }
    routine.leave();
}

export function release(
    plan: Plan,
    site: ScopeId | StartId | null,
    first: ActionId | null,
    after: ActionId | null,
    routine: mut<Routine>,
): void {
    const replace = is<Id<Start>>(site) ? site : null;
    const handler = is<Id<Start>>(site) ? null : site;
    const suffix = common(plan, handler, first, after);
    let sharing = false;
    let current = first;
    while (current !== null) {
        const id = current;
        if (after !== null && id.same(after)) {
            break;
        }
        if (suffix !== null && suffix.first.same(id)) {
            sharing = true;
        }
        const action = plan.code.action(id);
        current = action.then;
        const work = action.work;
        const needed = performs(plan, id, routine);
        if (is<Select>(work)) {
            on(plan, id, routine);
            if (!needed) {
                continue;
            }
            const yes = routine.child();
            const no = routine.child();
            routine.enter(yes);
            release(plan, site, work.yes, null, routine);
            routine.leave();
            routine.enter(no);
            release(plan, site, work.no, null, routine);
            routine.leave();
            routine.branch(new IfFlag(work.flag.position), yes, no);
            continue;
        }
        const guard = is<RunEnd>(work) ? plan.code.release(work.step).when : null;
        if (is<ByFlag>(guard) && !needed && plan.projection.changes(id).count() === 0) {
            continue;
        }
        const branch = is<ByFlag>(guard) ? routine.child() : null;
        if (branch !== null) {
            routine.enter(branch);
        }
        on(plan, id, routine);
        if (needed) {
            routine.collecting = plan.projection.fails(id);
            workAt(plan, id, replace, routine);
            if (plan.projection.fails(id)) {
                failedEnd(plan, handler, failure(plan, id), sharing ? suffix : null, routine);
            }
        }
        if (branch !== null && is<ByFlag>(guard)) {
            routine.leave();
            routine.branch(new IfFlag(guard.flag.position), branch, null);
        }
    }
    if (suffix !== null) {
        const at = suffix.failed;
        routine.conditional(new IfReleaseFailed(at.position, suffix.separate));
        depart(plan.code, routeOf(plan, at), false, routine);
        routine.add(new Propagate(at.position));
        routine.leave();
    }
}
