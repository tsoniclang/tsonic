/** [lld]
 * Owns: The source, the count, the index and the item of a loop over values, and `yield*`
 * Excludes: Whether the source can be used
 */

import { design } from "../../design.js";
import type { ScopeId } from "../../core/storage/marks.js";
import { Origin } from "../../core/storage/origin.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId } from "../../typing/rows/expressions.js";
import { type Bound, type Iteration, type Relaying } from "../../typing/rows/statements.js";
import type { Frame } from "../frame/frame.js";

export class Walk implements ImplicitlyCopyable {
    private constructor(origin: Origin, frame: mut<Frame>, scope: ScopeId, source: SlotId, cursor: SlotId | null) {
        design();
    }

    static open(
        frame: mut<Frame>,
        rows: TypedRows,
        node: NodeId,
        source: ExpressionId,
        bound: Bound | null,
    ): Walk | null {
        design();
    }

    step(frame: mut<Frame>, element: TypeId): SlotId {
        design();
    }

    item(frame: mut<Frame>, rows: TypedRows, action: Iteration): void {
        design();
    }

    close(frame: mut<Frame>): void {
        design();
    }
}

export function relay(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Relaying): void {
    design();
}
