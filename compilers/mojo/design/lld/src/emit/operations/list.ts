/** [lld]
 * Owns: Native collection primitives with already evaluated inputs.
 * Excludes: Finding a preceding build or a following assignment.
 */

import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { mut } from "@platform/core";
import type { SourceSite } from "@program/rows/program";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { type uint32 } from "@platform/core";
import { type TypeId } from "@types/rows/type-rows";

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

/** [lld] The length of a list, a slice or an array as the selected number type. */
export function size(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    position: uint32,
): ExpressionId {
    design();
}

/** [lld] Removes the last element. The element belongs to the caller. */
export function pop(frame: mut<Frame>, call: Call<Use, Invocation>, values: IdList<Expression>): ExpressionId {
    design();
}

/** [lld] A runtime function whose first input is the list as a slice. The place in the source is its last input. */
export function partCall(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    name: RuntimeName,
): ExpressionId {
    design();
}

/** [lld] Adds one element or a run of elements. The selected input says whether the elements are moved or copied. */
export function append(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    owned: boolean,
): ExpressionId {
    design();
}

/** [lld] Empties a list whose elements need no planned end. */
export function removeContents(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    rest: ExpressionId,
): ExpressionId | null {
    design();
}

/** [lld] The type of an input of the selected call. */
export function inputType(frame: Frame, call: Call<Use, Invocation>, position: uint32): TypeId {
    design();
}

/** [lld] A runtime function on the list with the inputs in their order. */
export function listCall(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    name: RuntimeName,
): ExpressionId {
    design();
}
