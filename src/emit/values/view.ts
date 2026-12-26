import type { InterfaceBuild } from "@core/operations/build";
import type { Program } from "@program/rows/program";
import type { Routine } from "../../tree/routine.js";
import { View } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";

export function view(program: Program, row: InterfaceBuild, routine: mut<Routine>): boolean {
    const source = row.value.position;
    const result = row.result.position;
    const delivery = program.rows.deliveries.at(row.delivery);
    const type = routine.slots[source].type;
    if (type.keyword === "Fault" || type.view || row.access.mutable()) return false;
    if (row.access.owned() && (type.storage() || program.rows.cleanup(delivery.concrete) !== null)) return false;
    const loan = routine.slots[result].mode !== "";
    if (loan && row.access.owned()) return false;
    if (loan) routine.views.add(result);
    let assign = new Assign(result, new View(row.delivery.position, source, row.access.owned()));
    assign.bind = loan;
    assign.install = !loan;
    routine.statements.add(move(assign));
    return true;
}
