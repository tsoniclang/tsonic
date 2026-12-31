/** [lld]
 * Owns: Device views and split output bindings.
 * Excludes: Creating a pair object or repeating the boundary.
 */

import type { SourceSite } from "@program/rows/program";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { Split } from "@core/bodies/statements";

/** [lld] Project the supplied device extent with the selected read or change rights. */
export function devicePart(
    frame: mut<Frame>,
    type: TypeId,
    values: IdList<Expression>,
    site: SourceSite,
): ExpressionId {
    design();
}

/** [lld] Install the two chosen views after the single check. Retain both indicated origins. */
export function deviceSplit(
    reading: Reading,
    frame: mut<Frame>,
    node: Split<Use>,
    source: ExpressionId,
    at: ExpressionId,
): void {
    design();
}
