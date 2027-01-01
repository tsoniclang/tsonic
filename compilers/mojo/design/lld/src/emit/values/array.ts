import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
/** [lld] For an open list use the template of the expression at its original position, then the receiver binding when no expression was retained. Never infer the variable by matching closed element types. */
/** [lld] Construct a list in the type declared by its selected receiver, preserving the scope of an element parameter. */
/** [lld]
 * Owns: Native fixed storage.
 * Excludes: Inventing a fill operand or evaluating a source extent.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Build the closed shape from zero-valued elements, including nested and empty arrays. */
export function constructed(frame: mut<Frame>, id: ExpressionRef, receiver: BindingRef): ExpressionId {
    design();
}

/** [lld] An empty list literal provides the empty mutable origin in every change position. Populated lists retain the origins of their operands. */
export function emptyList(frame: mut<Frame>, id: ExpressionRef, receiver: BindingRef): ExpressionId {
    design();
}

export function filled(frame: mut<Frame>, type: TypeId, source: TypeId | null): ExpressionId {
    design();
}
/** [lld] The open type of a value in construction. Only a generic body has one. */
export function constructedType(frame: Frame, id: ExpressionRef, receiver: BindingRef): TypeId | null {
    design();
}

/** [lld] Take the exact type of a saved element before transferring it to a populated list. */
export function listStorage(
    frame: mut<Frame>,
    id: ExpressionRef,
    receiver: BindingRef,
    items: IdList<Expression>,
): ExpressionId {
    design();
}
