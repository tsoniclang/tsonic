import type { InterfaceBuild } from "@core/operations/build";
import type { Plan } from "../slots/plan.js";
import type { Routine } from "../../tree/routine.js";
import { View } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";

export function view(plan: Plan, row: InterfaceBuild, routine: mut<Routine>): boolean {
    const source = row.value.position;
    const result = row.result.position;
    const delivery = plan.program.rows.deliveries.at(row.delivery);
    const type = routine.slots[source].type;
    if (type.keyword === "Fault" || (type.view && row.access.owned()) || row.access.mutable()) return false;
    let assign = new Assign(result, new View(row.delivery.position, source, row.access.owned(), type, delivery.concrete.position));
    assign.install = row.access.owned();
    routine.statements.add(move(assign));
    return true;
}
