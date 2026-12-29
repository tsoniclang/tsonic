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

export function itemName(arm: TypeId): string {
    design();
}
export function takeName(arm: TypeId): string {
    design();
}

export function scheduledBox(link: Link, union: TypeId): boolean {
    design();
}

export function boxedType(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    design();
}

export function fieldValue(link: mut<Link>, value: ExpressionId, arm: TypeId): ExpressionId {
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

export function insertField(
    link: mut<Link>,
    union: TypeId,
    read: boolean,
    arm: TypeId,
    item: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Repack a field read into another field read. Preserve the dynamic tag, forward matching typed optional fields by identity in destination order and supply None for additional arms. Never unwrap a possibly inactive field. */
export function readFields(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    design();
}
