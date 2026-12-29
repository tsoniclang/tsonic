/** [lld]
 * Owns: Hold the parent of a computed destination or an array during evaluation of an operand
 * Excludes: Deciding whether an access conflicts
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import type { IdList } from "../../base/identity/list.js";
import { type PlaceId, type Taken } from "../../core/storage/place.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import { Segment } from "./places.js";

export function needsPin(rows: TypedRows, input: ExpressionId): boolean {
    design();
}

export function hold(frame: mut<Frame>, node: NodeId, place: PlaceId): SlotId {
    design();
}

export function unpin(frame: mut<Frame>, node: NodeId, slot: SlotId | null): void {
    design();
}

export function pinParent(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    destination: PlaceId,
    value: ExpressionId,
): SlotId | null {
    design();
}

export function arrayPath(segments: mut<Arena<Segment>>, prefix: IdList<TypedExpression>, base: ExpressionId): Segment {
    design();
}

export class ArrayPin implements ImplicitlyCopyable {
    readonly site: NodeId;

    constructor(site: NodeId, path: Segment) {
        design();
    }

    place(frame: mut<Frame>, rows: TypedRows, segments: Arena<Segment>, root: Taken | null): PlaceId | null {
        design();
    }

    hold(frame: mut<Frame>, place: PlaceId): SlotId {
        design();
    }
}
