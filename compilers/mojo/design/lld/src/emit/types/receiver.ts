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

/** [lld] Build an interface read with the ordinary immutable loan of the chosen receiver. A branch can hold that receiver in a guarded local. Carry the origin returned by the loan through the interface field. */
export function readView(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    value: ExpressionId,
    slice: boolean,
): ExpressionId {
    design();
}

/** [lld] Select the concrete place or span by original delivery number. Read an optional field only on the corresponding arm. A singleton needs no discriminant. */
export function subject(
    link: mut<Link>,
    input: ExpressionId,
    count: uint32,
    number: uint32,
    concrete: TypeId,
): ExpressionId {
    design();
}

export function readSubject(link: mut<Link>, count: uint32, number: uint32, concrete: TypeId): ExpressionId {
    design();
}

/** [lld] Construct the selected layout with the supplied code. A tag-only function needs no payload. A capture-free value entering a layout with an environment uses the empty object. Carry an existing slice count when present. */
export function descriptor(
    link: mut<Link>,
    type: TypeId,
    code: ExpressionId,
    object: ExpressionId | null,
    count: ExpressionId | null,
): ExpressionId {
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
