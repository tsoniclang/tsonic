import type { ClosureBuild } from "@core/operations/build";
import type { OperationId } from "@core/operations/operation";
import type { Slot } from "@core/storage/slot";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { CaptureValue, Environment } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { Assign } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";

// Each capture already has its own slot after evaluation in the enclosing body.
export function environment(plan: Plan, id: OperationId, row: ClosureBuild, routine: mut<Routine>): boolean {
    const program: borrow<Program> = plan.program;
    const bodies = new BodyList(program);
    const method = bodies.closure(row.body);
    const local = row.captures.count !== 0 && plan.localEnvironments.has(id.position);
    let closure = new Environment(method, local);
    for (let i: uint32 = 0; i < row.captures.count; i += 1) {
        const capture = plan.code.body.rows.captures.at(plan.code.body.rows.pool.at(row.captures, i));
        const source = capture.value.position;
        const slot = routine.slots[source];
        const body = program.rows.closures.at(row.body).code.body.captures;
        const input = program.rows.closures.at(row.body).code.body.rows.pool.at<Slot>(body, i);
        const field = program.rows.closures.at(row.body).code.body.rows.slots.at(input);
        const fault = slot.type.keyword === "Fault";
        if (fault && field.content.mutable()) return false;
        const byValue = field.content.read() && (fault || slot.type.keyword === "Binding");
        const loan = !byValue && !field.content.owned() && !slot.type.view && slot.type.keyword !== "UnionLoan";
        closure.captures.add(new CaptureValue(source, loan, field.content.owned() && slot.type.storage(), fault));
    }
    if (local) routine.environments.add(method);
    let assignment = new Assign(row.result.position, move(closure));
    assignment.install = true;
    routine.statements.add(move(assignment));
    return true;
}
