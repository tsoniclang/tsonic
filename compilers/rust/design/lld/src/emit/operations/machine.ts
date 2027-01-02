/** [lld]
 * For an open atomic element require its native bound. Keep the closed width and pointer checks for a concrete element.
 * Use the selected element operation for end and executor delivery. A written variable is not a physical type with a trivial end.
 * Owns: Admitted Rust machine operations.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import type { Source } from "../frame/source.js";
import { type mut } from "@platform/core";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { type Expression } from "../../tree/expression.js";
import { MachineTarget } from "@core/operations/machine";

/** [lld] Use prepared native arguments at invoke. Apply only the admitted operation and premise. Preserve instruction failure without adding a runtime site. The native read of a union gives a reference to the whole stored value. Return the place behind it, from which the consumer selects or lends the arms. */
export function machineCall(
    frame: mut<Frame>,
    page: Source,
    target: MachineTarget,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
): ExpressionId | null {
    design();
}
