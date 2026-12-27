import type { ActionId } from "@core/bodies/release";
import type { StartId } from "@core/bodies/ways";
import type { ScopeId } from "@core/storage/marks";
import type { Routine } from "../../tree/routine.js";
import { SetFlag } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";

export function declare(plan: Plan, scope: ScopeId, routine: mut<Routine>): void {
    const flags = plan.projection.flags(scope);
    for (let i: uint32 = 0; i < flags.count(); i += 1) {
        const id = flags.at(i);
        routine.flags.add(id.position);
        routine.statements.add(new SetFlag(id.position, plan.code.flag(id).start, null));
    }
}

// The projection orders every guard before the write of its presence bit.
export function on(plan: Plan, id: StartId | ActionId, routine: mut<Routine>): void {
    const changes = plan.projection.changes(id);
    for (let i: uint32 = 0; i < changes.count(); i += 1) {
        const change = plan.code.change(changes.at(i));
        const unless = change.unless;
        routine.statements.add(new SetFlag(change.flag.position, change.value, unless === null ? null : unless.position));
    }
}
