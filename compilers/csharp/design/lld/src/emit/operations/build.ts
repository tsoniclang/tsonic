import { design } from "../../../design.js";
import type { OperationId } from "@core/operations/operation";
import type { Plan } from "../slots/plan.js";
import type { Routine } from "../../tree/routine.js";
import { type Shapes } from "../../layout/size.js";
import { Begin } from "@core/operations/build";
import { Assign } from "../../tree/statement.js";

export function begin(shapes: Shapes, row: Begin): Assign {
    design();
}

export function initialize(plan: Plan, id: OperationId, available: uint32, routine: mut<Routine>): uint32 {
    design();
}
