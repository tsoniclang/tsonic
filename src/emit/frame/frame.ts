import type { ScopeId } from "@core/storage/marks";
import { Numbers } from "@program/targets/cases";
import { Finalizers } from "../control/finalizer.js";
import type { Plan } from "../slots/plan.js";

export class Frame {
    readonly plan: borrow<Plan, plan>;
    numbers: Numbers;
    guards: Finalizers;
    open: ScopeId[];
    unconditional: Set<uint32>;

    constructor(plan: Plan) {
        this.plan = plan;
        this.numbers = new Numbers(plan.code, plan.outline, plan.exits);
        this.open = [];
        this.unconditional = new Set<uint32>();
        this.guards = new Finalizers();
    }
}
