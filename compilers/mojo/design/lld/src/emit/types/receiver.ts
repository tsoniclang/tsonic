import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import { type TypeId } from "@types/rows/type-rows";
import { StructField } from "../../tree/item.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function receiverFields(
    link: mut<Link>,
    type: TypeId,
    fields: mut<IdList<StructField>>,
    codeName: string,
): void {
    design();
}

export function readView(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    value: ExpressionId,
    slice: boolean,
): ExpressionId {
    design();
}

export function readSubject(link: mut<Link>, count: uint32, number: uint32, concrete: TypeId): ExpressionId {
    design();
}

export function valueOf(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    object: ExpressionId,
    count: ExpressionId | null,
): ExpressionId {
    design();
}

export function plainFunction(link: mut<Link>, type: TypeId, number: uint32): ExpressionId {
    design();
}
