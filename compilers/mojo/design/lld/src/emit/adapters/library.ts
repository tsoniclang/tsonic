/** [lld]
 * Owns: Selected foreign-call adaptation.
 * Excludes: An adapter making a task, launch or supplier decision.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Invocation } from "@program/targets/control/bodies";
import type { ExternalId } from "@core/storage/key";
import type { SourceSite } from "@program/rows/program";

/** [lld] Resolve the chosen binding once. Convert the prepared formals in order. Apply the given native callback and launch identities before handoff. Translate failure at this site. */
export function libraryCall(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    target: ExternalId,
    site: SourceSite,
): ExpressionId | null {
    design();
}
