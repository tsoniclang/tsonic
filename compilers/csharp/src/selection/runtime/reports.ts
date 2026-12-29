import type { Program } from "@program/rows/program";
import { optionalPayload } from "@program/types/type-contents";
import { kindInt32, kindString } from "@types/domains/domains";
import { fieldAt } from "../../layout/class.js";
import { armTag } from "../../layout/union.js";
import { NativeArm, ReportBinding } from "../../tree/binding.js";
import type { InstanceId } from "@core/storage/key";
import type { FailurePlan } from "@program/targets/selection/failure";
import type { TypeId } from "@types/rows/type-rows";

// The order belongs to the checked private factory for this installation.
export class Reports {
    readonly factory: InstanceId;
    readonly binding: ReportBinding;
    readonly detail: TypeId;

    constructor(program: Program, plan: FailurePlan) {
        this.factory = plan.factory;
        this.detail = plan.detail;
        const payload = optionalPayload(program, plan.detail);
        if (payload === null) {
            throw new Error("Missing checked detail arm");
        }
        const code = fieldAt(program, payload, 1).type;
        let binding = new ReportBinding(
            plan.factory.position,
            plan.report.position,
            plan.detail.position,
            payload.position,
            armTag(program, payload),
        );
        binding.category = fieldAt(program, payload, 0).type.position;
        binding.native = code.position;
        for (let i: uint32 = 0; i < plan.count(); i += 1) {
            binding.kinds.add(armTag(program, plan.kind(i)));
        }
        for (let i: uint32 = 0; i < program.types.memberCount(code); i += 1) {
            const arm = program.types.member(code, i);
            const kind = program.types.kind(arm);
            if (!kind.same(kindInt32) && !kind.same(kindString)) {
                continue;
            }
            binding.arms.add(new NativeArm(kind.same(kindInt32), armTag(program, arm)));
        }
        this.binding = move(binding);
    }
}
