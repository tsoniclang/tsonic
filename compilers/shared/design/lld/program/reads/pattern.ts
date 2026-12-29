/** [lld]
 * Owns: Give the symbolic intervals and destinations of an UnpackList
 * Excludes: Choosing the storage of a gap
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import type { OperationId } from "../../core/operations/operation.js";
import { UnpackList } from "../../core/operations/parts.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type origins, type uint32 } from "../../platform/core.js";

export class Interval implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly after: uint32 | null;
    readonly destination: SlotId | null;

    constructor(first: uint32, after: uint32 | null, destination: SlotId | null) {
        design();
    }
}

export class Pattern {
    private readonly source: borrow<Body, body>;

    constructor(body: Body, row: UnpackList) {
        design();
    }

    count(): uint32 {
        design();
    }

    at(i: uint32): Interval {
        design();
    }
}

export function pattern(body: Body, operation: OperationId): origins<Pattern, body> {
    design();
}
