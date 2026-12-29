/** [lld]
 * Owns: The native call boundary after child evaluation.
 * Excludes: Choosing suppliers or repeating argument preparation.
 */

import type { ImplicitlyCopyable, mut } from "@platform/core";
import type { SourceSite } from "@program/rows/program";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Expression as SelectedExpression, Invocation } from "@program/targets/control/bodies";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

/** [lld] One evaluated invocation. Retain its actual target, evaluated callee, original site and selected device diagnostic independently of child calls. */
export class PreparedCall implements ImplicitlyCopyable {
    readonly target: ExpressionId;
    readonly callee: ExpressionId | null;
    readonly site: SourceSite;
    readonly diagnostic: string | null;
    constructor(target: ExpressionId, callee: ExpressionId | null, site: SourceSite, diagnostic: string | null) {
        this.target = target;
        this.callee = callee;
        this.site = site;
        this.diagnostic = diagnostic;
    }
}

/** [lld] Bind the native destination and prepare the observed arguments. Take Forward.number or Submissions.launches from expression.kernel. Perform all fallible adapter preparation while the caller still owns the values. */
export function prepareCall(
    callee: ExpressionId | null,
    frame: mut<Frame>,
    expression: SelectedExpression,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId {
    design();
}

/** [lld] Exercise the specified simultaneous or deferred rights at their cuts. Commit the prepared transfers at Call.handoff once. No conversion, launch selection or failing preparation remains. */
export function handoff(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    design();
}

/** [lld] At Call.invoke enter the already bound routine with the prepared arguments, including any selected executor. Use only its own failed outcome. Attach retention on success. Pass a selected Callable through its native call method. Never apply an object as a native function. */
export function invoke(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    prepared: PreparedCall,
    values: IdList<Expression>,
): ExpressionId | null {
    design();
}
