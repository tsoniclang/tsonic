import { ByFlag, Either, type Release } from "@core/bodies/release";
import type { Routine } from "../../tree/routine.js";
import { Else, End, IfFlag, ReleaseValue, SetFlag } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";
import { placeValue } from "../values/place.js";

function action(plan: Plan, step: Release, routine: mut<Routine>): void {
    const cleanup = plan.program.rows.cleanup(step.type);
    const hook = cleanup === null || step.plain ? null : cleanup.hook;
    const free = plan.program.rows.shared(step.type);
    if (hook === null && !free) return;
    const place = placeValue(plan.program, plan.code.body.rows, step.place);
    if (place === null) throw new Error("A release needs an address");
    routine.statements.add(new ReleaseValue(move(place), hook === null ? null : hook.position, free));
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
        const condition = step.when;
        if (is<ByFlag>(condition)) {
            routine.statements.add(new IfFlag(condition.flag.position));
            if (plan.flags.readAgain(id)) routine.statements.add(new SetFlag(condition.flag.position, false, null));
            action(plan, step, routine);
            routine.statements.add(new End());
        } else action(plan, step, routine);
    }
}
