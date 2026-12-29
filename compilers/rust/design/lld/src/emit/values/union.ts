/** [lld]
 * Owns: Rust enum tests and widening.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Use } from "@program/targets/control/events";
import type { TypeTest, Cast } from "@core/bodies/expressions";

/** [lld] Change the closed representation once at the supplied delivery. */
export function widen(
    frame: mut<Frame>,
    page: Source,
    row: Cast<Use>,
    value: ExpressionId,
    target: TypeId,
): ExpressionId | null {
    design();
}

/** [lld] Use matches! on the selected alternatives without taking ownership of a tested payload. */
export function test(frame: mut<Frame>, page: Source, row: TypeTest<Use>, value: ExpressionId): ExpressionId {
    design();
}
