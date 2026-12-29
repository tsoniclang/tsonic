import { design } from "../../../design.js";
import type { Routine } from "../../tree/routine.js";
import type { Plan } from "../slots/plan.js";
import { type Target, type Call } from "@core/operations/call";
import { Assign } from "../../tree/statement.js";

export function call(plan: Plan, operation: Call, target: Target, routine: mut<Routine>): Assign | null {
    design();
}
