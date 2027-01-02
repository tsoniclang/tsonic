/** [lld]
 * Owns: `LoanNodes`: one number for everything in a program that is lent or holds a loan
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Field } from "../../core/storage/layout.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { type BodyList, SlotSpace } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";

export class LoanNodes {
    readonly slots: SlotSpace;
    readonly outside: uint32;

    constructor(program: Program, bodies: BodyList) {
        design();
    }

    count(): uint32 {
        design();
    }
    slot(body: uint32, slot: SlotId): uint32 {
        design();
    }
    constant(id: ModuleConstantId): uint32 {
        design();
    }
    field(id: Id<Field>): uint32 {
        design();
    }

    functionInput(type: TypeId, position: uint32): uint32 {
        design();
    }
    functionResult(program: Program, type: TypeId): uint32 {
        design();
    }

    member(seen: TypeId, member: uint32, position: uint32): uint32 {
        design();
    }

    view(seen: TypeId): uint32 | null {
        design();
    }
    /** [lld] A nonlocal place that can keep a loan, including the outside world,
     * constants, fields and interface views. A callable or member signature
     * and the receiver during cleanup only connect callers to consumers. */
    retains(node: uint32): boolean {
        design();
    }
    released(type: TypeId): uint32 | null {
        design();
    }
}

export function inputCount(program: Program, id: InstanceId): uint32 {
    design();
}
