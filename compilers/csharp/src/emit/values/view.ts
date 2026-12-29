import type { InterfaceBuild } from "@core/operations/build";
import type { OperationId } from "@core/operations/operation";
import type { Plan } from "../slots/plan.js";
import type { Routine } from "../../tree/routine.js";
import { Type } from "../../tree/type.js";
import { View } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";

export function view(plan: Plan, id: OperationId, row: InterfaceBuild, routine: mut<Routine>): boolean {
    const source = row.value.position;
    const result = row.result.position;
    const delivery = plan.program.delivery(row.delivery);
    const type = routine.slots[source].type;
    if (row.access.mutable()) {
        return false;
    }
    let value = new View(row.delivery.position, source, row.access.owned(), type, delivery.concrete.position);
    if (!type.view && plan.localCells.contains(id.position)) {
        value.local = id.position;
        routine.cells.set(id.position, new Type("global::Tsonic.Runtime.Frame"));
    }
    let assign = new Assign(result, value);
    assign.install = row.access.owned() && routine.slots[result].type.storage();
    routine.add(move(assign));
    return true;
}
