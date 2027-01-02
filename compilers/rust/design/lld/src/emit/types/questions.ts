/** [lld] Emit a conditional read capability for a structural test of a
 * Use the declared role of the predicate subject. A read of an optional record is an option
 * of the borrowed payload. Project its fields under the borrow of the test input.
 * An input used only by reference may be unsized. On a forwarding routine use the subject mapped into that routine by the shared requirement.
 * Only supplies carrying a test answer index the declared questions. Derived cleanup and copy requests have no question slot.
 * declared parameter. The static implementations consume the positive arms
 * published by shared for each distinct supplied term. Match with a loan,
 * use the represented field of each positive arm, and leave other arms
 * absent. The test and each guarded read use the same capability. Retain
 * only operations used by the routine.
 */
import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { ExpressionRef } from "@core/bodies/structure";
import type { InstanceId } from "@core/storage/key";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Forms } from "./typing.js";

export function questionTraits(tree: mut<Tree>, forms: Forms): void {
    design();
}

export function questionBounds(tree: mut<Tree>, forms: Forms, id: InstanceId, rows: mut<IdList<Type>>): void {
    design();
}

export function structuralTest(
    frame: mut<Frame>,
    page: Source,
    at: ExpressionRef,
    value: ExpressionId,
): ExpressionId | null {
    design();
}

export function structuralField(
    frame: mut<Frame>,
    page: Source,
    type: TypeId,
    name: string,
    value: ExpressionId,
): ExpressionId | null {
    design();
}
