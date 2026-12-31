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

/** [lld] For a borrowed pointer arm construct the destination typed Optional explicitly. Convert the pointer at the input of the Optional while the granted origin is known. Do not assume implicit conversion through a nested generic. */
export function insertField(
    link: mut<Link>,
    union: TypeId,
    read: boolean,
    arm: TypeId,
    item: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] The loan of a union with one arm and `null`, as the loan of a union with fields. The tag follows the test for a value, the optional is the item of its arm, and every other item is absent. The caller has given the loan a name. */
export function optionalFields(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Repack a field read into another field read. Preserve the dynamic tag, match fields by arm identity in destination order and supply None for additional arms. The source view has already taken the declared input origins. Forward each matching Optional intact. Never unwrap an inactive field or cast away an origin. */
export function readFields(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Wrap a present pointer for an optional read field of the declared arm. Its origin conversion must be accepted by Mojo at the pointer boundary. */
function readItem(link: mut<Link>, arm: TypeId, value: ExpressionId): ExpressionId {
    design();
}
