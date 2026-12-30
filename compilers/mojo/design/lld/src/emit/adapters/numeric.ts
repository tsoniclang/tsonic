/** [lld]
 * Owns: Device number width and checked operation spelling.
 * Excludes: Inferring overflow or an error site from adjacent operations.
 */

import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { SourceSite } from "@program/rows/program";
import type { NumericConversion, NumericOperation } from "@types/domains/operators";

/** [lld] Apply the supplied native operation to the evaluated operands and preserve the checked fault on the device. */
export function deviceNumber(
    frame: mut<Frame>,
    op: NumericOperation | NumericConversion,
    left: ExpressionId,
    right: ExpressionId | null,
    site: SourceSite,
): ExpressionId {
    design();
}

/** [lld] Bind the result once and report failure against the original span. */
export function deviceResult(frame: mut<Frame>, origin: SourceSite, value: ExpressionId, code: uint32): ExpressionId {
    design();
}
