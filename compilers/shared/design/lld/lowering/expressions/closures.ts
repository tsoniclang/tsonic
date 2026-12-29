/** [lld]
 * Owns: The rows of the arrows, `ClosureBuild` with its captured values and the root of a captured place in the body
 * Excludes: Access rules
 */

import { design } from "../../design.js";
import type { ClosureId } from "../../core/storage/key.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ArrowValue, type ExpressionId } from "../../typing/rows/expressions.js";
import { Enclosed, type Frame } from "../frame/frame.js";

export class ArrowRow implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly type: TypeId;
    readonly suspension: FunctionModifier | null;

    constructor(node: NodeId, type: TypeId, suspension: FunctionModifier | null) {
        design();
    }
}

export class Arrows {
    readonly first: uint32;

    constructor(first: uint32) {
        design();
    }

    count(): uint32 {
        design();
    }

    add(this: mut<Arrows>, node: NodeId, type: TypeId, suspension: FunctionModifier | null): void {
        design();
    }

    insert(this: mut<Arrows>, node: NodeId, type: TypeId, suspension: FunctionModifier | null): void {
        design();
    }

    append(this: mut<Arrows>, other: Arrows): void {
        design();
    }

    at(closure: ClosureId): borrow<ArrowRow, this> {
        design();
    }
    node(closure: ClosureId): NodeId {
        design();
    }
    type(closure: ClosureId): TypeId {
        design();
    }
}

export function enclosed(rows: TypedRows, arrow: ArrowValue): List<Enclosed> {
    design();
}

/** [lld]
 * Create FunctionValue with captures in evaluation order and the numbered
 * arrow body. Use distinct bindings in that body's own stamped frame.
 */
export function close(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, arrow: ArrowValue): SlotId {
    design();
}
