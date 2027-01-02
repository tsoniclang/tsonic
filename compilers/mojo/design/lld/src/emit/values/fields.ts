/** [lld] Derive test and read method names from the unique arm name in the representative. */
/** [lld] The loan of a stored text arm is a span of its bytes. The loan of a nontext place keeps the pointer convention. */
/** [lld] Place the representative tag before the matching stored member. Use the same arm correspondence for its name and position. */
/** [lld]
 * Owns: Closed native sum fields and their read views.
 * Excludes: Selecting source alternatives or rechecking membership tests.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Type } from "../../tree/type.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function fieldChoice(link: Link, type: TypeId): boolean {
    design();
}

export function itemName(link: Link, union: TypeId, arm: TypeId): string {
    design();
}
export function takeName(link: Link, union: TypeId, arm: TypeId): string {
    design();
}

export function scheduledBox(link: Link, union: TypeId): boolean {
    design();
}

export function boxedType(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    design();
}

export function ownerPlace(link: mut<Link>, union: TypeId, arm: TypeId, place: ExpressionId): ExpressionId {
    design();
}

export function fieldValue(link: mut<Link>, union: TypeId, value: ExpressionId, arm: TypeId): ExpressionId {
    design();
}

export function readField(link: mut<Link>, arm: TypeId, place: ExpressionId): ExpressionId {
    design();
}

export function makeFields(
    link: mut<Link>,
    union: TypeId,
    form: Id<Type>,
    arm: TypeId,
    item: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Construct one owned field and leave every other field empty. For overlapping mutable alternatives pass Which[tag] and the selected payload alone. Infer each occupied origin from that payload, giving unused positions EmptyChange. */
export function insertField(
    link: mut<Link>,
    union: TypeId,
    arm: TypeId,
    item: ExpressionId,
    declared: TypeId | null,
): ExpressionId {
    design();
}

export function viewName(link: Link, union: TypeId, arm: TypeId, test: boolean): string {
    design();
}
