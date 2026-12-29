/** [lld]
 * Owns: Device diagnostics at the selected event site.
 * Excludes: Introducing a host exception on a device.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { SourceSite } from "@program/rows/program";
import type { BoundCheck } from "@program/targets/control/events";
import type { NumericOperation } from "@types/domains/operators";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Use the original module and span for the native failure record. */
export function devicePlace(link: mut<Link>, site: SourceSite, message: string): ExpressionId {
    design();
}

/** [lld] Encode the first reported device fault without changing its source. */
export function noted(frame: mut<Frame>, origin: SourceSite, code: uint32, message: string): ExpressionId {
    design();
}

/** [lld] Read the checked index and length once. Apply the selected policy and device failure convention. */
export function deviceBound(
    reading: Reading,
    frame: mut<Frame>,
    check: BoundCheck,
    site: SourceSite,
    length: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Guard the selected division and preserve truncation and failure attribution. */
export function division(
    frame: mut<Frame>,
    op: NumericOperation,
    first: ExpressionId,
    second: ExpressionId,
    origin: SourceSite,
): ExpressionId {
    design();
}

/** [lld] Select the checked value or a safe register zero after reporting a device fault. */
export function deviceRead(frame: mut<Frame>, type: TypeId, value: ExpressionId, test: ExpressionId): ExpressionId {
    design();
}

/** [lld] Form the native loan with the selected bounds condition and mutability. */
export function deviceLoan(
    frame: mut<Frame>,
    type: TypeId,
    element: ExpressionId,
    test: ExpressionId,
    change: boolean,
): ExpressionId {
    design();
}
