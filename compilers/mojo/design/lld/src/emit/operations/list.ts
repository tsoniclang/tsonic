/** [lld]
 * Owns: Native collection primitives with already evaluated inputs.
 * Excludes: Finding a preceding build or a following assignment.
 */

import type { Resize, ListAction } from "@core/operations/machine";
import type { SourceSite } from "@program/rows/program";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Invocation } from "@program/targets/control/bodies";
import type { RuntimeName } from "../../runtime/catalog.js";

/** [lld] Read input and result types at the supplied expression identities. Use the selected method and Resize.clone. Publish a shortened length before its selected EndRange. Prepare the native detachment for clear or resize at the supplied invocation point. The projected EndRange owns ending its elements. Pop transfers its item to the result. It has no end at the call. */
export function machineList(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    row: ListAction,
): ExpressionId | null {
    design();
}

/** [lld] Create the typed span from the supplied subrange and retain its originating owner. */
export function part(frame: mut<Frame>, call: Call<Use, Invocation>, values: IdList<Expression>): ExpressionId {
    design();
}

/** [lld] Preserve argument order and supply the runtime span only when required. */
export function plainCall(
    frame: mut<Frame>,
    values: IdList<Expression>,
    name: RuntimeName,
    site: SourceSite,
): ExpressionId {
    design();
}

/** [lld] Bind the already evaluated detachment operation to a supplied replacement. With no planned ends an ordinary native detached range may be disposed directly. Bind the release of the detached list as a single expression. A plain detached list needs only native disposal. */
function removeContents(frame: mut<Frame>, call: Call<Use, Invocation>, rest: ExpressionId): ExpressionId | null {
    design();
}

/** [lld] Resolve the already selected Resize.clone through the same native placement as a direct call. An instance emitted on the receiver takes the fill as self. A free routine takes it after any executor input. Append only a successfully returned clone. A missing clone uses native duplication. */
function nextElement(frame: mut<Frame>, action: Resize, fill: ExpressionId): ExpressionId {
    design();
}
