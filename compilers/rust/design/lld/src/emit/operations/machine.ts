/** [lld]
 * Owns: Admitted Rust machine operations.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import type { Source } from "../frame/source.js";
import { type mut, type uint32 } from "@platform/core";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { type Expression } from "../../tree/expression.js";
import { MachineTarget } from "@core/operations/machine";
import type { TypeId } from "@types/rows/type-rows";
import type { Types } from "@types/formation/formation";

/** [lld] Use prepared native arguments at invoke. Apply only the admitted operation and premise. Preserve the site for instruction failure. The native read of a union gives a reference to the whole stored value. Return the place behind it, from which the consumer selects or lends the arms. */
export function machineCall(
    frame: mut<Frame>,
    page: Source,
    target: MachineTarget,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
): ExpressionId | null {
    design();
}

/** [lld] The type of the storage that a built-in operation fills with this input, or null. */
export function storedInput(types: Types, target: MachineTarget, index: uint32): TypeId | null {
    design();
}
