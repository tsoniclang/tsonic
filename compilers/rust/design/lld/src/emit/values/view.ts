/** [lld]
 * Owns: Native interface views.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Use } from "@program/targets/control/events";
import type { Cast } from "@core/bodies/expressions";

/** [lld] Wrap or project the selected representation. Keep the required backing and no longer lifetime. */
export function view(frame: mut<Frame>, page: Source, row: Cast<Use>, value: ExpressionId): ExpressionId {
    design();
}
