/** [lld]
 * Owns: Prove immediate consumption and completion of a task
 * Excludes: Choosing the platform resumption order
 */

import { design } from "../../../design.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { type ImplicitlyCopyable, type uint32 } from "../../../platform/core.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";

export class Immediate implements ImplicitlyCopyable {
    readonly call: OperationId;
    readonly callee: uint32;
    readonly requiresInlineResume: boolean;

    constructor(call: OperationId, callee: uint32, requiresInlineResume: boolean) {
        design();
    }
}

// Mark reached calls whose owned task can outlive immediate consumption.
// A body with no such call needs no marks.
export function retainedCalls(program: Program, code: Verified): Uint32Vector | null {
    design();
}

export class ReadyTasks {
    constructor(program: Program, bodies: BodyList) {
        design();
    }

    completes(body: uint32): boolean {
        design();
    }

    at(body: uint32, wait: OperationId): Immediate | null {
        design();
    }
}

export function ready(program: Program, bodies: BodyList): ReadyTasks {
    design();
}
