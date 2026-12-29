/** [lld]
 * Owns: Admitted Rust machine operations.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Invocation } from "@program/targets/control/bodies";
import type { MachineTarget } from "@core/operations/machine";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { SourceSite } from "@program/rows/program";

/** [lld] Use prepared native arguments at invoke. Apply only the admitted operation and premise. Preserve the site for instruction failure. */
export function machineCall(
    frame: mut<Frame>,
    page: Source,
    target: MachineTarget,
    call: Invocation,
    inputs: IdList<Expression>,
    site: SourceSite,
): ExpressionId | null {
    design();
}
