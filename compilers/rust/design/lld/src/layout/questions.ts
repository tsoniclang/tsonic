import type { Provider } from "@program/targets/needs/range";
import type { List } from "@platform/list";
import type { ImplicitlyCopyable } from "@platform/core";
import type { EndPlan } from "./ends.js";
import type { Requirements } from "@program/targets/needs/carry";
import type { InstanceId } from "@core/storage/key";
import type { OverloadKey } from "@core/storage/key";
/** [lld] Only a structural question over a parameter needs a conditional
 * Index driver demand for every selected definition when a driver is present.
 * A definition can depend on a member call even without any task transfer.
 * A Fields condition carries the record that describes the projection. It is the condition, not its record, that identifies a test.
 * record view. Use the question declared by shared, without testing the
 * supplied types for structural conformance again.
 */
import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Needs } from "@program/targets/needs/sites";
import type { TypeId } from "@types/rows/type-rows";

export function question(program: Program, declared: Needs, index: uint32): TypeId | null {
    design();
}

/** [lld] Select the read form for a lexical dispatch axis used solely through reads. */
export function readSelector(program: Program, key: OverloadKey): boolean {
    design();
}

/** [lld] Index the supplied disposal choices once. Only the true answers
 * transfer to the driver. Only an ordinary answer contributes an end
 * failure. Record which written groups have both kinds of caller context.
 * The presence and location of the choice come only from shared. */
export class Disposals {
    constructor(program: Program, requirements: Requirements, ends: EndPlan) {
        design();
    }
    any(): boolean {
        design();
    }
    transfers(index: uint32): boolean {
        design();
    }
    fails(index: uint32): boolean {
        design();
    }
    driven(group: InstanceId): boolean {
        design();
    }
    conditional(group: InstanceId): boolean {
        design();
    }
}

/** [lld] A selected inherent method covers a receiver declaration if its
 * contract has no arguments or a declared provider fixes every argument.
 * Match the declared class and the complete fixed contract from shared.
 * Retain the specific application for dependent arguments, method parameters
 * and overloads. A selected instance alone cannot justify generalization. */
export class WitnessReceiver implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly family: uint32 | null;
    constructor(type: TypeId, family: uint32 | null) {
        design();
    }
}

/** [lld] Check the declared provider on the selected class before
 * binding its receiver. A closed supplier of an open role is insufficient. */
export function receiverFamily(
    program: Program,
    receiver: TypeId,
    target: InstanceId,
    role: TypeId,
    declared: List<Provider>,
): uint32 | null {
    design();
}
