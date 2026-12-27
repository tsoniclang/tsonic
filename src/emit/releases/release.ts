import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import { type ActionId, ByFlag, EndRemaining, Fields, FirstStore, IfReady, Install, Lose, Range, Release, type RemainingParts, reverseAcquisition, RunEnd, Select, Unclaimed, Whole } from "@core/bodies/release";
import { FailedEnd, Possible, type Start, type StartId, Value } from "@core/bodies/ways";
import type { ScopeId } from "@core/storage/marks";
import { Call } from "@core/operations/call";
import { UnpackList } from "@core/operations/parts";
import { call } from "../operations/call.js";
import { endUnclaimed } from "../operations/parts.js";
import { append } from "../slots/append.js";
import { Write } from "@core/operations/transfer";
import { fieldAt, fieldRun, identity } from "../../layout/class.js";
import { Member, Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { Else, End, IfFlag, IfReleaseFailed, Propagate } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";
import { placeValue } from "../values/place.js";
import { transfer } from "../operations/transfer.js";
import { depart } from "../control/finalizer.js";
import { selectCases } from "../control/scope.js";
import { on } from "./flags.js";
import { Steps, stepRelease } from "./step.js";

export function releaseIssue(plan: Plan): string | null {
    for (let i: uint32 = 0; i < plan.code.releaseCount(); i += 1) {
        const step = plan.code.release(new Id<Release>(i));
        if (placeValue(plan.shapes, plan.code.body, step.place) === null) return "cleanup of a projected or captured place";
    }
    return null;
}

function endField(plan: Plan, parts: RemainingParts, position: uint32, routine: mut<Routine>): void {
    const type = plan.code.body.slot(parts.source).type;
    let value = new Reference(parts.source.position);
    if (identity(plan.program, type)) value.fields.add(new Member("object", type.position));
    value.fields.add(new Member("f", position));
    const field = fieldAt(plan.program, type, position);
    stepRelease(new Steps(plan.shapes, plan.releasing), field.type, value, routine, null);
}

function fields(plan: Plan, parts: RemainingParts, live: Fields, routine: mut<Routine>): void {
    const run = live.positions;
    if (parts.order.same(reverseAcquisition)) {
        for (let i = run.count; i > 0; i -= 1) {
            const field = plan.code.field(plan.code.at(run, i - 1));
            endField(plan, parts, field.position, routine);
        }
        return;
    }
    let present = new Set<uint32>();
    for (let i: uint32 = 0; i < run.count; i += 1) {
        present.add(plan.code.field(plan.code.at(run, i)).position);
    }
    const type = plan.code.body.slot(parts.source).type;
    for (let i = fieldRun(plan.program, type).count; i > 0; i -= 1) {
        if (present.has(i - 1)) endField(plan, parts, i - 1, routine);
    }
}

function remaining(plan: Plan, work: EndRemaining, routine: mut<Routine>): void {
    const parts = plan.code.remaining(work.parts);
    const live = parts.live;
    const rows: borrow<Body> = plan.code.body;
    if (is<Whole>(live)) {
        const type = rows.slot(parts.source).type;
        const steps = new Steps(plan.shapes, plan.releasing);
        stepRelease(steps, type, new Reference(parts.source.position), routine, null);
    } else if (is<Fields>(live)) fields(plan, parts, live, routine);
    else if (is<Unclaimed>(live)) {
        const unpack = rows.row(live.unpack).operation;
        if (!is<UnpackList>(unpack)) throw new Error("Unclaimed needs a list pattern");
        endUnclaimed(rows, unpack, routine.collecting, routine);
    } else {
        const op = rows.row(live.bounds).operation;
        if (!is<Call>(op)) throw new Error("Range needs a collection call");
        let step = call(plan.shapes, rows, op, routine, plan.choices);
        if (step === null) throw new Error("Missing detached collection operation");
        step.collect = routine.collecting;
        append(plan, live.bounds, routine, move(step));
    }
}

function workAt(plan: Plan, id: ActionId, replace: StartId | null, routine: mut<Routine>): void {
    const work = plan.code.action(id).work;
    const steps = new Steps(plan.shapes, plan.releasing);
    if (is<RunEnd>(work)) {
        const step = plan.code.release(work.step);
        // The ready home and the consumer compete for one offer in the runtime.
        if (is<IfReady>(step.when)) return;
        const place = placeValue(plan.shapes, plan.code.body, step.place);
        if (place === null) throw new Error("A release needs an address");
        if (!place.constant && routine.lent.has(place.slot)) return;
        stepRelease(steps, step.type, place, routine, null);
    } else if (is<EndRemaining>(work)) remaining(plan, work, routine);
    else if (is<Lose>(work)) {
        const result = work.result;
        if (is<Value>(result) && result.mode.owned()) {
            stepRelease(steps, result.type, new Reference(result.slot.position), routine, null);
        }
    } else if (is<Install>(work)) {
        const write = plan.code.body.row(work.write).operation;
        if (!is<Write>(write)) throw new Error("Install must name a write");
        let item = transfer(plan.shapes, plan.code.body, write);
        if (item === null) throw new Error("Missing installation address");
        if (replace !== null && is<FirstStore>(plan.code.replaced(replace))) item.install = false;
        routine.statements.add(move(item));
    } else throw new Error("Select needs two action arms");
}

// The failed action is already consumed. Only its failure route can now run.
function failedEnd(plan: Plan, handler: ScopeId | null, id: ActionId, routine: mut<Routine>): void {
    const action = plan.code.action(id);
    const points = plan.code.boundaries(action.scope);
    // The closed edge enters a new close. Its incoming context can differ
    // from the one already bound to this action's FailedEnd.
    const outcome = action.failure;
    if (!is<Possible>(outcome)) throw new Error("Impossible failure of an end");
    for (let i: uint32 = 0; i < points.count; i += 1) {
        const at = plan.code.at(points, i);
        const start = plan.code.start(at);
        const site = start.site;
        if (!is<FailedEnd>(site) || !site.action.same(id)) continue;
        const answer = plan.code.answer(at);
        if (!is<Possible>(answer) || !answer.route.same(outcome.route)) continue;
        routine.fallible = true;
        routine.statements.add(new IfReleaseFailed(at.position));
        on(plan, at, routine);
        selectCases(plan, at, routine);
        const route = plan.code.route(answer.route);
        depart(plan.code, route.to, false, routine);
        release(plan, handler, route.first, protectedTail(plan, at, handler), routine);
        routine.statements.add(new Propagate(at.position));
        routine.statements.add(new End());
        return;
    }
    throw new Error("Missing failure start for an active end");
}

// The current finally cannot run again. The next outer one will run
// while Propagate unwinds. Keep its suffix in that handler alone.
function protectedTail(plan: Plan, start: StartId, handler: ScopeId | null): ActionId | null {
    const exits = plan.code.exits(start);
    for (let i: uint32 = 0; i < exits.count; i += 1) {
        const exit = plan.code.exit(plan.code.at(exits, i));
        if (handler !== null && exit.scope.same(handler)) continue;
        if (plan.projection.region(exit.scope) !== null) return exit.first;
    }
    return null;
}

export function release(plan: Plan, site: ScopeId | StartId | null, first: ActionId | null, after: ActionId | null, routine: mut<Routine>): void {
    const replace = is<Id<Start>>(site) ? site : null;
    const handler = is<Id<Start>>(site) ? null : site;
    let current = first;
    while (current !== null) {
        const id = current;
        if (after !== null && id.same(after)) return;
        const action = plan.code.action(id);
        current = action.then;
        const work = action.work;
        const needed = plan.projection.work(id);
        if (is<Select>(work)) {
            on(plan, id, routine);
            if (!needed) continue;
            routine.statements.add(new IfFlag(work.flag.position));
            release(plan, site, work.yes, null, routine);
            routine.statements.add(new Else());
            release(plan, site, work.no, null, routine);
            routine.statements.add(new End());
            continue;
        }
        const guard = is<RunEnd>(work) ? plan.code.release(work.step).when : null;
        if (is<ByFlag>(guard) && !needed && plan.projection.changes(id).count() === 0) continue;
        if (is<ByFlag>(guard)) routine.statements.add(new IfFlag(guard.flag.position));
        on(plan, id, routine);
        // The detach and the mutation share one instruction, even for plain elements.
        if (needed || (is<EndRemaining>(work) && is<Range | Unclaimed>(plan.code.remaining(work.parts).live))) {
            routine.collecting = plan.projection.fails(id);
            workAt(plan, id, replace, routine);
            if (plan.projection.fails(id)) failedEnd(plan, handler, id, routine);
        }
        if (is<ByFlag>(guard)) routine.statements.add(new End());
    }
}
