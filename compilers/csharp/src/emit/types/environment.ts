import type { Suppliers } from "@program/targets/suppliers";
import type { ClosureBuild } from "@core/operations/build";
import type { OperationId } from "@core/operations/operation";
import type { Slot } from "@core/storage/slot";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { CaptureValue, Environment } from "../../tree/expression.js";
import { Type } from "../../tree/type.js";
import type { Routine } from "../../tree/routine.js";
import { Assign } from "../../tree/statement.js";
import { plainWrapper } from "../releases/step.js";
import type { Plan } from "../slots/plan.js";

// Each capture already has its own slot after evaluation in the enclosing body.
export function environment(plan: Plan, id: OperationId, row: ClosureBuild, routine: mut<Routine>): void {
    const program: borrow<Program> = plan.program;
    const bodies: borrow<BodyList> = plan.shapes.selected.bodies;
    const method = bodies.closure(row.body);
    const jobs: borrow<Suppliers | null> = plan.choices.jobs;
    const handoff = jobs !== null && jobs.carriesJob(routine.method, row.result);
    const local = !handoff && plan.localCells.contains(id.position) ? id.position : null;
    let closure = new Environment(method, local);
    for (let i: uint32 = 0; i < row.captures.count; i += 1) {
        const capture = plan.code.body.capture(plan.code.body.at(row.captures, i));
        const source = capture.value.position;
        const slot = routine.slots[source];
        const body = program.closure(row.body).code.body.captures;
        const input = program.closure(row.body).code.body.at<Slot>(body, i);
        const field = program.closure(row.body).code.body.slot(input);
        const byValue =
            field.content.read() && (slot.type.scalar || slot.type.keyword === "global::Tsonic.Runtime.Binding");
        const loan =
            !byValue &&
            !field.content.owned() &&
            !slot.type.view &&
            slot.type.keyword !== "global::Tsonic.Runtime.UnionLoan";
        if (loan && routine.outcome !== null && !slot.captured) {
            routine.nativeSlots.insert(source);
        }
        if (field.content.owned() && plan.releasing.has(field.type) && !plainWrapper(plan.shapes, field.type)) {
            closure.releases = true;
        }
        closure.captures.push(new CaptureValue(source, loan, field.content.owned() && slot.type.storage()));
    }
    if (local !== null) {
        routine.cells.set(
            local,
            new Type(closure.releases ? "global::Tsonic.Runtime.Frame" : `global::Tsonic.Runtime.Cell<E${method}>`),
        );
    }
    let assignment = new Assign(row.result.position, move(closure));
    assignment.install = routine.slots[row.result.position].type.storage();
    routine.add(move(assignment));
}
