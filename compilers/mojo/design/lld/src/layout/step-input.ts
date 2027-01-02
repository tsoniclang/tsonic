/** [lld]
 * Owns: Find the open declaration and selected input of a typed release in a generic routine.
 * Read the selected ends of ordinary, nonsuspending routines. A storage range uses the element of its explicit call once. Only a family with a numbered step needs the fully applied runtime end for its native siblings. Forward the input through the corresponding
 * argument of each ordinary generic call until no caller acquires another parameter. Keep exact
 * positions where the caller must supply the closed function, including a loan or an executor end without a numbered step.
 * A numbered step carries the executor loan exactly where its release does.
 * Excludes: Selecting release order, changing the shared cleanup or creating runtime dispatch.
 */
import { design } from "../../design.js";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Subject } from "@program/targets/parameters/subject";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

export class StepInput implements ImplicitlyCopyable {
    readonly declared: TypeId;
    readonly type: TypeId;
    constructor(declared: TypeId, type: TypeId) {
        design();
    }
}

/** [lld] Use the declared argument of a bare parameter, or the same nested declaration when every position is unchanged. */
export function forwarded(
    program: Program,
    caller: Subject,
    callee: Subject,
    key: InstanceKey,
    declared: TypeId,
): TypeId | null {
    design();
}

export class StepInputs {
    constructor(program: Program, layout: Layout) {
        design();
    }

    /** [lld] The formal type at the end and the actual type whose function the caller supplies. */
    at(id: InstanceId): StepInput | null {
        design();
    }

    /** [lld] A parameter used by a step whose exact function cannot be passed through this routine. */
    exact(id: InstanceId, position: uint32): boolean {
        design();
    }
}
