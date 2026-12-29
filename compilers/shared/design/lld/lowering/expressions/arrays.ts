/** [lld]
 * Owns: Array and list construction, counts, index snapshots, checks, element steps and map entry lookup
 * Excludes: Proof of bounds
 */

import { design } from "../../design.js";
import { type PlaceId, type Taken } from "../../core/storage/place.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    type Element,
    type ExpressionId,
    type ListValue,
    type TypedExpression,
} from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function unsigned(frame: mut<Frame>, n: uint32): Taken {
    design();
}

export function extentOf(frame: mut<Frame>, term: TypeId): Taken {
    design();
}

export function lengthOf(frame: mut<Frame>, node: NodeId, place: PlaceId, bound: TypeId): Taken {
    design();
}

export function buildArray(
    frame: mut<Frame>,
    row: TypedExpression,
    count: uint32,
    fill: boolean,
    values: mut<List<Taken | null>>,
): SlotId | null {
    design();
}

export function leading(rows: TypedRows, list: ListValue): uint32 {
    design();
}

export class Fill implements ImplicitlyCopyable {
    constructor(id: ExpressionId, part: ExpressionId | null, count: uint32) {
        design();
    }

    apply(frame: mut<Frame>, rows: TypedRows, values: mut<List<Taken | null>>): Taken | null {
        design();
    }
}

export class Snapshot implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly element: Element;

    constructor(id: ExpressionId, element: Element, hold: SlotId | null, place: PlaceId | null) {
        design();
    }

    save(frame: mut<Frame>, rows: TypedRows, value: Taken): void {
        design();
    }
}
