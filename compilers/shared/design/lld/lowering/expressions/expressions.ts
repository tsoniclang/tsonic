/** [lld]
 * Owns: Explicit expression stack, ordered inputs and suspended arms
 * Excludes: Statement nesting
 */

import { design } from "../../design.js";
import { type Taken } from "../../core/storage/place.js";
import { type mut } from "../../platform/core.js";
import { type PassingMode } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function destinationRoot(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    design();
}

export function discard(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): void {
    design();
}

export function supplied(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, first: Taken): Taken | null {
    design();
}

export function expression(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    design();
}

export function granted(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode | null): Taken | null {
    design();
}
