/** [lld] An explicit storage end consumes the selected slot through the declared step parameter where present. */
/** [lld]
 * Owns: Closed machine operation to native runtime and primitive selection.
 * Excludes: Reading an ordinary class by spelling to infer a machine operation.
 */

import type { TypeId } from "@types/rows/type-rows";
import { design } from "../../../design.js";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Interior, Storage } from "@core/operations/machine";
import type { RuntimeName } from "../../runtime/catalog.js";
import { IdList } from "@base/identity/list";
import { type mut } from "@platform/core";
import { type Invocation } from "@program/targets/control/bodies";
import { type ExpressionId } from "../frame/expression.js";
import { type Frame } from "../frame/frame.js";
import { type Expression } from "../../tree/expression.js";
import { type MachineTarget, ScalarUnit } from "@core/operations/machine";
import { type SourceSite } from "@program/rows/program";

/** [lld] Name the requested typed storage primitive and retain initialized-range obligations. Both readslot and editslot return native pointers. Project the place with the selected signature content before observing or reborrowing the result. */
export function storageName(row: Storage): RuntimeName {
    design();
}

/** [lld] Use the selected cell action and access without strengthening its exclusion guarantee. Project all three pointer-producing cell actions with the same loan-result convention as slot access. */
export function interiorName(row: Interior): RuntimeName {
    design();
}

/** [lld] Stores a value and gives the old one to the caller. Only the caller decides whether the old value is used. */
export function exchange(frame: mut<Frame>, operation: Invocation, values: IdList<Expression>): ExpressionId {
    design();
}

/** [lld] The runtime object that a machine operation makes. A generic body writes its open type: Slots[Row[Self.V]](UInt32(0)). */
export function construct(
    frame: mut<Frame>,
    node: Call<Use, Invocation>,
    values: IdList<Expression>,
    target: MachineTarget,
): ExpressionId {
    design();
}

/** [lld] An operation on raw storage by its catalogued name. */
export function storage(
    frame: mut<Frame>,
    target: MachineTarget,
    values: IdList<Expression>,
    site: SourceSite,
    element: TypeId | null,
): ExpressionId {
    design();
}

/** [lld] An operation on one number or one code unit. */
export function scalar(frame: mut<Frame>, site: SourceSite, values: IdList<Expression>, row: ScalarUnit): ExpressionId {
    design();
}
