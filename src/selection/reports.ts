import type { InstanceId } from "@core/storage/key";
import type { FailurePlan } from "@program/targets/selection/failure";
import type { TypeId } from "@types/rows/type-rows";

// The order belongs to the checked private factory for this installation.
export class Reports {
    readonly factory: InstanceId;
    readonly report: TypeId;
    readonly detail: TypeId;
    readonly kinds: TypeId[];

    constructor(plan: FailurePlan) {
        this.factory = plan.factory;
        this.report = plan.report;
        this.detail = plan.detail;
        let kinds: TypeId[] = [];
        for (let i: uint32 = 0; i < plan.count(); i += 1) kinds.add(plan.kind(i));
        this.kinds = move(kinds);
    }
}
