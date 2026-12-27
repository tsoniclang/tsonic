import { rowAt, rowCount } from "@platform/list";
import type { StartId } from "@core/bodies/ways";
import type { Region } from "@program/targets/control/regions";
import type { ScopeId } from "@core/storage/marks";
import type { Routine } from "../../tree/routine.js";
import { SelectCase } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";

// Each protected region has one native selector. Shared cases retain the
// complete destination, even for an empty interval of actions.
function number(region: Region, start: StartId): uint32 {
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const item = rowAt(region.cases, i);
        for (let j: uint32 = 0; j < item.starts.count(); j += 1) {
            if (item.starts.at(j).same(start)) return item.number;
        }
    }
    throw new Error("Missing protected start");
}

export function selectCases(plan: Plan, start: StartId, routine: mut<Routine>): void {
    const exits = plan.code.exits(start);
    for (let i: uint32 = 0; i < exits.count; i += 1) {
        const exit = plan.code.exit(plan.code.at(exits, i));
        const region: borrow<Region | null> = plan.projection.region(exit.scope);
        if (region === null) continue;
        routine.statements.add(new SelectCase(exit.scope.position, number(region, start), false));
    }
}

export function boundary(plan: Plan, start: StartId, scope: ScopeId): boolean {
    const exits = plan.code.exits(start);
    for (let i: uint32 = 0; i < exits.count; i += 1) {
        if (plan.code.exit(plan.code.at(exits, i)).scope.same(scope)) return true;
    }
    return false;
}
