import { design } from "../../../design.js";
import { type ActionId, type StartId } from "@core/bodies/release";
import type { ScopeId } from "@core/storage/marks";
import type { Routine } from "../../tree/routine.js";
import type { Plan } from "../slots/plan.js";

export function releaseIssue(plan: Plan): string | null {
    design();
}

export function performs(plan: Plan, id: ActionId, routine: Routine): boolean {
    design();
}

export function release(
    plan: Plan,
    site: ScopeId | StartId | null,
    first: ActionId | null,
    after: ActionId | null,
    routine: mut<Routine>,
): void {
    design();
}
