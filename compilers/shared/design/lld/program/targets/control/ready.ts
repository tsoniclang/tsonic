/** [lld]
 * Owns: Prove immediate consumption and completion of a task
 * Excludes: Choosing the platform resumption order
 */

import { design } from "../../../design.js";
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

export class ReadyTasks {
    constructor(program: Program, bodies: BodyList) {
        design();
    }

    at(body: uint32, wait: OperationId): Immediate | null {
        design();
    }
}

export function ready(program: Program, bodies: BodyList): ReadyTasks {
    design();
}
