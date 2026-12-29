import { design } from "../../../design.js";
import type { InterfaceBuild } from "@core/operations/build";
import type { OperationId } from "@core/operations/operation";
import type { Plan } from "../slots/plan.js";
import type { Routine } from "../../tree/routine.js";

export function view(plan: Plan, id: OperationId, row: InterfaceBuild, routine: mut<Routine>): boolean {
    design();
}
