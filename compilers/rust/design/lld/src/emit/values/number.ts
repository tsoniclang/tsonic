/** [lld]
 * Owns: Native Rust scalar arithmetic and conversions.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Scalar, Cast, Compare } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { SourceSite } from "@program/rows/program";
import type { BinaryOperator } from "../../tree/operator.js";

/** [lld] Perform the selected packed width adjustment at the field boundary. */
export function fieldWidth(frame: mut<Frame>, value: ExpressionId, signed: boolean, store: boolean): ExpressionId {
    design();
}

/** [lld] Preserve comparison domain and signedness. */
export function relation(row: Compare<Use>): BinaryOperator {
    design();
}

/** [lld] Choose an exact native scalar operator or wrapping method. Emit division and shift checks under the selected outcome. */
export function checked(
    frame: mut<Frame>,
    row: Scalar<Use>,
    left: ExpressionId,
    right: ExpressionId | null,
    site: SourceSite,
): ExpressionId {
    design();
}

/** [lld] Emit the selected check before a conversion that would saturate or truncate differently. */
export function convert(frame: mut<Frame>, row: Cast<Use>, value: ExpressionId, site: SourceSite): ExpressionId {
    design();
}
