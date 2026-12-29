/** [lld]
 * Responsibility: Associate a selected operation with its private read or its completed value
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { NumericBits } from "../../platform/bits.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import { InstanceKey, type InstanceId, type ModuleConstantId } from "../../core/storage/key.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Made } from "../rows/made.js";

export function answerKey(bindings: Bindings, node: NodeId, key: InstanceKey): InstanceKey | null {
    design();
}

type Answer = ModuleConstantId | ConstantId | Constant;

export class Answers {
    made: Made;

    constructor() {
        design();
    }

    reserve(this: mut<Answers>, site: NodeId, position: uint32, root: InstanceId, key: InstanceKey | null): void {
        design();
    }

    learn(this: mut<Answers>, position: uint32, bits: NumericBits): void {
        design();
    }

    number(position: uint32): NumericBits | null {
        design();
    }

    operand(id: InstanceId): uint32 | null {
        design();
    }

    add(this: mut<Answers>, site: NodeId, value: Answer, key: InstanceKey | null): void {
        design();
    }

    relocate(this: mut<Answers>, source: Arena<Constant>, target: mut<Arena<Constant>>): void {
        design();
    }

    has(site: NodeId, key: InstanceKey | null): boolean {
        design();
    }

    at(site: NodeId, key: InstanceKey | null): Answer {
        design();
    }
}
