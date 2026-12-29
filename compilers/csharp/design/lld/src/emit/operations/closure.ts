import { design } from "../../../design.js";
import type { Plan } from "../slots/plan.js";
import type { Routine } from "../../tree/routine.js";
import { type Call, type ValueTarget } from "@core/operations/call";
import { Assign } from "../../tree/statement.js";

export function valueCall(plan: Plan, operation: Call, target: ValueTarget, routine: Routine): Assign | null {
    design();
}
