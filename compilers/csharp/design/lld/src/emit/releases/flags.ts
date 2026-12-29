import { design } from "../../../design.js";
import type { ActionId, StartId } from "@core/bodies/release";
import type { ScopeId } from "@core/storage/marks";
import type { Routine } from "../../tree/routine.js";
import type { Plan } from "../slots/plan.js";

export function declare(plan: Plan, scope: ScopeId, routine: mut<Routine>): void {
    design();
}

export function on(plan: Plan, id: StartId | ActionId, routine: mut<Routine>): void {
    design();
}
