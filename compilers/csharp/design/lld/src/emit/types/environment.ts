import { design } from "../../../design.js";
import type { ClosureBuild } from "@core/operations/build";
import type { OperationId } from "@core/operations/operation";
import type { Routine } from "../../tree/routine.js";
import type { Plan } from "../slots/plan.js";

export function environment(plan: Plan, id: OperationId, row: ClosureBuild, routine: mut<Routine>): void {
    design();
}
