/** [lld]
 * Project the ordered End requirements of each definition. A step consumes its selected receiver at the
 * verified event. Keep its error, executor and call supply independent of every other step, even for the same type.
 * A storage range retains the operation that walks its elements. Physical queue membership stays in the release plan.
 * Only the corresponding requirement may provide the step of a caller or an exact closed implementation.
 */
import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { RequirementId } from "@program/targets/needs/need";
import type { Requirements } from "@program/targets/needs/carry";
import type { TypeId } from "@types/rows/type-rows";

export class StepInput implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    readonly declared: TypeId;
    readonly type: TypeId;
    constructor(requirement: RequirementId, declared: TypeId, type: TypeId) {
        design();
    }
}

/** [lld] One indexed sequence of required steps in the order of the published signature. */
export class StepInputs {
    constructor(requirements: Requirements) {
        design();
    }
    /** [lld] The number of distinct supplied release operations on this definition. */
    count(id: InstanceId): uint32 {
        design();
    }
    /** [lld] The formal and the receiver of the operation at this exact position. */
    at(id: InstanceId, position: uint32): StepInput {
        design();
    }
}
