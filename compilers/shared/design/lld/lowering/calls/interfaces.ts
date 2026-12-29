/** [lld]
 * Owns: Install the chosen conversion in core
 * Excludes: Conformance
 */

import { design } from "../../design.js";
import type { Taken } from "../../core/storage/place.js";
import { type mut } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function show(frame: mut<Frame>, row: TypedExpression, from: TypeId, object: Taken | null): Taken | null {
    design();
}
