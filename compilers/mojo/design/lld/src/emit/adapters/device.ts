/** [lld]
 * Owns: Calls within one selected device body.
 * Excludes: Identifying a device child from an ordinal in a host instance.
 */

import type { PreparedCall } from "../expressions/calls.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Invocation } from "@program/targets/control/bodies";

/** [lld] Address the supplied device number directly and pass context, receiver, selected arguments and diagnostic site once. */
export function deviceCall(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    prepared: PreparedCall,
): ExpressionId | null {
    design();
}
