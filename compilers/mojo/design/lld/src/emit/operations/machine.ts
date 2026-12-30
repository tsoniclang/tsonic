/** [lld]
 * Owns: Closed machine operation to native runtime and primitive selection.
 * Excludes: Reading an ordinary class by spelling to infer a machine operation.
 */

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
import type { Interior, MachineTarget, Storage } from "@core/operations/machine";
import type { RuntimeName } from "../../runtime/catalog.js";

/** [lld] Name the requested typed storage primitive and retain initialized-range obligations. Both readslot and editslot return native pointers. Project the place with the selected signature content before observing or reborrowing the result. */
export function storageName(row: Storage): RuntimeName {
    design();
}

/** [lld] Use the selected cell action and access without strengthening its exclusion guarantee. Project all three pointer-producing cell actions with the same loan-result convention as slot access. */
export function interiorName(row: Interior): RuntimeName {
    design();
}

/** [lld] For ReplaceValue.view of Absence, execute exchangeplace once, consume the old empty shell and deliver None. Never project a payload from it. Dispatch the exact carrier, atomic, list, slice, scalar, error or replacement action. Preserve order and width after handoff. For storageEnd with a replacement, bind the native slot take and release to the same invocation. EndRange consumes one slot of carrier.element there. Do not release it in the call as well. */
export function machineCall(
    frame: mut<Frame>,
    node: Call<Use, Invocation>,
    values: IdList<Expression>,
    target: MachineTarget,
    site: SourceSite,
): ExpressionId | null {
    design();
}
