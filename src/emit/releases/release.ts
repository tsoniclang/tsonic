import { Id } from "@base/identity/id";
import { type ActionId, ByFlag, EndRemaining, Fields, IfReady, Install, Lose, Release, RunEnd, Select, Whole } from "@core/bodies/release";
import { FailedEnd, Possible, type StartId, Value } from "@core/bodies/ways";
import { Write } from "@core/operations/transfer";
import { fieldAt } from "../../layout/class.js";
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

function remaining(plan: Plan, work: EndRemaining, routine: mut<Routine>): void {
    const parts = plan.code.remaining(work.parts);
    const live = parts.live;
    const type = plan.code.body.slot(parts.source).type;
    const steps = new Steps(plan.shapes, plan.releasing);
    if (is<Whole>(live)) {
        stepRelease(steps, type, new Reference(parts.source.position), routine, null);
        return;
    }
    if (!is<Fields>(live)) throw new Error("Missing detached range or unpack partition");
    for (let i: uint32 = 0; i < live.positions.count; i += 1) {
        const field = plan.code.field(plan.code.at(live.positions, i));
        let value = new Reference(parts.source.position);
        value.fields.add(new Member("f", field.position));
        stepRelease(steps, fieldAt(plan.program, type, field.position).type, value, routine, null);
    }
}

function workAt(plan: Plan, id: ActionId, routine: mut<Routine>): void {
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
        const item = transfer(plan.shapes, plan.code.body, write);
        if (item === null) throw new Error("Missing installation address");
        routine.statements.add(move(item));
    } else throw new Error("Select needs two action arms");
}

// The failed action is already consumed. Only its failure route can now run.
function failedEnd(plan: Plan, source: StartId, id: ActionId, routine: mut<Routine>): void {
    const action = plan.code.action(id);
    const points = plan.code.boundaries(action.scope);
    const context = plan.code.start(source);
    for (let i: uint32 = 0; i < points.count; i += 1) {
        const at = plan.code.at(points, i);
        const start = plan.code.start(at);
        const site = start.site;
        if (!is<FailedEnd>(site) || !site.action.same(id)) continue;
        const answer = plan.code.answer(at);
        if (!is<Possible>(answer)) continue;
        const closing = start.closing;
        const active = context.closing;
        if (closing === null ? active !== null : active === null || !closing.same(active)) continue;
        routine.fallible = true;
        routine.statements.add(new IfReleaseFailed(at.position));
        on(plan, at, routine);
        selectCases(plan, at, routine);
        const route = plan.code.route(answer.route);
        depart(plan.code, route.to, false, routine);
        release(plan, at, route.first, null, routine);
        routine.statements.add(new Propagate(at.position));
        routine.statements.add(new End());
        return;
    }
    throw new Error("Missing failure start for an active end");
}

export function release(plan: Plan, start: StartId, first: ActionId | null, after: ActionId | null, routine: mut<Routine>): void {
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
            release(plan, start, work.yes, null, routine);
            routine.statements.add(new Else());
            release(plan, start, work.no, null, routine);
            routine.statements.add(new End());
            continue;
        }
        const guard = is<RunEnd>(work) ? plan.code.release(work.step).when : null;
        if (is<ByFlag>(guard) && !needed && plan.projection.changes(id).count() === 0) continue;
        if (is<ByFlag>(guard)) routine.statements.add(new IfFlag(guard.flag.position));
        on(plan, id, routine);
        if (needed) {
            routine.collecting = plan.projection.fails(id);
            workAt(plan, id, routine);
            if (plan.projection.fails(id)) failedEnd(plan, start, id, routine);
        }
        if (is<ByFlag>(guard)) routine.statements.add(new End());
    }
}
