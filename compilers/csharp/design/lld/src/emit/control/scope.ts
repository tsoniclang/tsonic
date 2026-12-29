import { design } from "../../../design.js";
import type { ScopeId } from "@core/storage/marks";
import type { StartId } from "@core/bodies/release";
import type { Routine } from "../../tree/routine.js";
import type { Plan } from "../slots/plan.js";

export function selectCases(plan: Plan, start: StartId, routine: mut<Routine>, inside: ScopeId | null): void {
    design();
}
