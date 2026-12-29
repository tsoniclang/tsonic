import { design } from "../../../design.js";
import type { ScopeId } from "@core/storage/marks";
import type { Plan } from "../slots/plan.js";

export class Frame {
    readonly plan: borrow<Plan, plan>;
    readonly scope: ScopeId;

    constructor(plan: Plan, scope: ScopeId) {
        design();
    }
}
