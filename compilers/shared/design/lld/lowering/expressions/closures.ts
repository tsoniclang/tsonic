/** [lld]
 * Owns: The rows of the arrows, `ClosureBuild` with its captured values and the root of a captured place in the body
 * Excludes: Access rules
 */

import type { Point } from "../../core/bodies/structure.js";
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

/** [lld] The closure and the point at which it takes its captures. */
export class Closed implements ImplicitlyCopyable {
    /** [lld] Built function value. */
    readonly result: SlotId;
    /** [lld] One acceptance after the last successful capture. */
    readonly handoff: Point;

    constructor(result: SlotId, handoff: Point) {
        design();
    }
}

/** [lld]
 * Create FunctionValue with captures in evaluation order and the numbered
 * arrow body. Use distinct bindings in that body's own stamped frame.
 * A captured path names the whole checked projection. A known selector
 * uses the very same constant as its storage step. Record the bound
 * proof before acquiring the captured element. The capture handoff
 * shares the closure build point after the final successful capture.
 * Finish the path after its borrow, copy or move so the occurrence
 * names the acquisition of this capture before the closure handoff.
 * When a capture selects a clone routine its input is the read of the
 * captured path. The call, not the path, supplies the owned capture.
 */
export function close(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, arrow: ArrowValue): Closed {
    design();
}
