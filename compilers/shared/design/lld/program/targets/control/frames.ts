/** [lld]
 * Owns: Prove when a producer frame can use local storage
 * Excludes: Determining producer progress
 */

import { design } from "../../../design.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Body } from "../../../core/bodies/body.js";
import { Call } from "../../../core/operations/call.js";
import { Fillers } from "../../../core/bodies/fillers.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { SlotId } from "../../../core/storage/slot.js";
import { type uint32 } from "../../../platform/core.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";

export function makerOf(body: Body, fillers: Fillers, slot: SlotId): OperationId | null {
    design();
}

export function frameBody(program: Program, bodies: BodyList, call: Call): uint32 | null {
    design();
}

export function nativeWalks(program: Program, bodies: BodyList, body: uint32): Uint32Vector {
    design();
}

export class Frames {
    constructor(program: Program, bodies: BodyList) {
        design();
    }

    inside(body: uint32, call: OperationId): boolean {
        design();
    }

    walk(body: uint32, loop: OperationId, running: boolean): boolean {
        design();
    }

    relay(body: uint32, loop: OperationId): OperationId | null {
        design();
    }

    traversal(body: uint32, call: OperationId, running: boolean): OperationId | null {
        design();
    }

    circle(body: uint32): uint32 | null {
        design();
    }
}
