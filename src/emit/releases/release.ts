import { Cleanup } from "@core/storage/layout";
import { storage } from "../../layout/shape.js";
import { Steps, stepRelease } from "./step.js";
import { ByFlag, Either, type Release } from "@core/bodies/release";
import type { Routine } from "../../tree/routine.js";
import { Propagate, Else, End, IfFlag, ReleaseValue, SetFlag } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";
import { placeValue } from "../values/place.js";

// Check only release work selected by the shared plan. The empty list has number zero.
export function releaseIssue(plan: Plan): string | null {
    for (let list: uint32 = 1; list < plan.releases.lists(); list += 1) {
        const step = plan.code.facts.releases.at(plan.releases.first(list));
        if (is<Either>(step)) continue;
        const place = placeValue(plan.shapes, plan.code.body, step.place);
        if (place === null) return "cleanup of a projected or captured place";
    }
    return null;
}

function action(plan: Plan, step: Release, routine: mut<Routine>): void {
    const place = placeValue(plan.shapes, plan.code.body, step.place);
    if (place === null) throw new Error("A release needs an address");
    if (!place.constant && routine.lent.has(place.slot)) return;
    if (!step.plain || !is<Cleanup>(plan.program.cleanup(step.type))) stepRelease(new Steps(plan.shapes, plan.releasing), step.type, place, routine, null);
    else if (storage(plan.shapes, step.type)) routine.statements.add(new ReleaseValue(move(place), null, true));
}

export function release(plan: Plan, first: uint32, routine: mut<Routine>): void {
    for (let list = first; list !== 0; list = plan.releases.rest(list)) {
        const id = plan.releases.first(list);
        const step = plan.code.facts.releases.at(id);
        if (is<Either>(step)) {
            routine.statements.add(new IfFlag(step.flag.position));
            release(plan, plan.releases.of(step.first), routine);
            routine.statements.add(new Else());
            release(plan, plan.releases.of(step.second), routine);
            routine.statements.add(new End());
            continue;
        }
        routine.collecting = plan.releases.fails(id);
        const condition = step.when;
        if (is<ByFlag>(condition)) {
            routine.statements.add(new IfFlag(condition.flag.position));
            if (plan.flags.readAgain(id)) routine.statements.add(new SetFlag(condition.flag.position, false, null));
            action(plan, step, routine);
            routine.statements.add(new End());
        } else action(plan, step, routine);
    }
}

// A run of inline lists has a single last error. A replacing write commits
// the prepared value between collecting the error and propagating it.
export function propagate(routine: mut<Routine>): void {
    routine.fallible = true;
    routine.statements.add(new Propagate());
}
