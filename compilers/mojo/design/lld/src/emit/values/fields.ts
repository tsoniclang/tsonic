import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Type } from "../../tree/type.js";
import { type ExpressionId } from "../frame/expression.js";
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
