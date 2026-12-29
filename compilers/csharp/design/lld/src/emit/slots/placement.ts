import { design } from "../../../design.js";
import { Choose } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { type Expression } from "../../tree/expression.js";
import { Assign, Line } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import type { Plan } from "./plan.js";

export function location(plan: Plan, id: OperationId): Line {
    design();
}

export function predicate(plan: Plan, id: OperationId, choice: Choose): Expression | null {
    design();
}

export function emitValue(plan: Plan, id: OperationId, routine: mut<Routine>, item: owned<Assign>): void {
    design();
}
