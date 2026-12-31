/** [lld] Project a text arm as a span under a read loan. No pointer load is needed. */
/** [lld] Read a view by the exact loan type of its active Variant alternative. Dereference a pointer once and leave a self-contained loan intact. */
/** [lld] A whole union and its lent conversion select the same boxed arm through the native pointer or scheduled box chosen for this union. */
/** [lld]
 * Owns: Access to an arm or a field shared by selected alternatives.
 * Excludes: Finding fields by name or choosing the set of alternatives.
 */

import { design } from "../../../design.js";
import type { mut, ImplicitlyCopyable } from "@platform/core";
import type { SharedField } from "@core/bodies/expressions";
import type { TypeId } from "@types/rows/type-rows";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

/** [lld] Native carrier of one evaluated union. A read may store pointers to the original arms while an owner can use a native Variant. */
export class UnionBase implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: ExpressionId;
    readonly read: boolean;

    constructor(type: TypeId, value: ExpressionId, read: boolean) {
        design();
    }
}

/** [lld] Select an arm by its given type. Project a Variant by native type, an optional with value and a field carrier with itemName. Expose an indirect read or box without moving the owner. */
export function armPlace(link: mut<Link>, base: UnionBase, type: TypeId): ExpressionId {
    design();
}

/** [lld] Evaluate the carrier once. Select the original field address by tag or Variant test in SharedField.members order. Use each Member.field and the arm layout. Load the selected address with the requested mutability. A member without a position cannot be the value here, because the checked test of the shape excluded it. Leave it out. One remaining member needs no test. It is an error if none remains. */
export function sharedPlace(frame: mut<Frame>, base: UnionBase, field: SharedField, change: boolean): ExpressionId {
    design();
}

/** [lld] Test one checked alternative against the original carrier. Use the same selector as armPlace for native owners and read views. */
export function holdsArm(link: mut<Link>, base: UnionBase, type: TypeId): ExpressionId {
    design();
}
