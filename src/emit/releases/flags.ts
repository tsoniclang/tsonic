import { Id } from "@base/identity/id";
import type { EdgeWay } from "@core/bodies/edge";
import type { Flag } from "@core/bodies/release";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import type { ReleaseFlags } from "@program/targets/flags";
import type { Routine } from "../../tree/routine.js";
import { SetFlag } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";

export function declare(plan: Plan, scope: ScopeId, routine: mut<Routine>): void {
    for (let link = plan.flags.begin(scope); link !== 0; link = plan.flags.next(link - 1)) {
        const flag = plan.code.facts.flags.at(new Id<Flag>(link - 1));
        routine.flags.add(link - 1);
        routine.statements.add(new SetFlag(link - 1, flag.start, null));
    }
}

export function on(flags: ReleaseFlags, id: OperationId, way: EdgeWay, routine: mut<Routine>): void {
    change(flags, id, way, true, routine);
    change(flags, id, way, false, routine);
}

function change(flags: ReleaseFlags, id: OperationId, way: EdgeWay, conditional: boolean, routine: mut<Routine>): void {
    let link = flags.changes(id);
    while (link !== 0) {
        const edge = flags.edge(link - 1);
        link = edge.next;
        const unless = edge.unless;
        if (!edge.way.same(way) || (unless !== null) !== conditional) continue;
        routine.statements.add(new SetFlag(edge.flag.position, edge.value, unless === null ? null : unless.position));
    }
}
