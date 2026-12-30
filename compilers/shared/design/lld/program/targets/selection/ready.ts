/** [lld]
 * Owns: Resolve producers and prove task consumption and completion before selecting root frames
 * Follow the sole taking use of each temporary from the producer to its await.
 * Every completed path must reach that use directly or by finishing enclosing scopes.
 * Require a quiet route at each step, including scope exits. A first installation
 * may only install its own transfer. Disallow intervening ends, changes to flags
 * or waiting context, named storage, other consumers and unrelated operations.
 * Failure before the call returns a task is outside this proof.
 * Excludes: Choosing the platform resumption order
 */

import { design } from "../../../design.js";
import type { Body } from "../../../core/bodies/body.js";
import type { Target } from "../../../core/operations/call.js";
import { Fillers } from "../../../core/bodies/fillers.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { type ImplicitlyCopyable, type uint32 } from "../../../platform/core.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";

export function makerOf(body: Body, fillers: Fillers, slot: SlotId): OperationId | null {
    design();
}

export function frameBody(program: Program, bodies: BodyList, callTarget: Target): uint32 | null {
    design();
}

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
