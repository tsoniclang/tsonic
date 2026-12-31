import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../../tree/type.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function storage(link: mut<Link>, owner: TypeId, logical: uint32): Id<Type> | null {
    design();
}

export function packedInput(link: mut<Link>, owner: TypeId, logical: uint32, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] `x=a`, one input of `newObject`. A struct without a written constructor stores the input as it is, so a packed field gets its wrapper here. The constructor that takes every field receives the unlabelled value by position and wraps it itself. */
export function fieldInput(link: mut<Link>, type: TypeId, position: uint32, value: ExpressionId): ExpressionId {
    design();
}

export class PackedValue implements ImplicitlyCopyable {
    readonly root: ExpressionId;
    readonly offset: ExpressionId;
    readonly logical: Id<Type>;
    readonly value: ExpressionId;
    readonly whole: Id<Type> | null;

    constructor(link: mut<Link>, root: ExpressionId, offset: ExpressionId, type: TypeId, whole: Id<Type> | null) {
        design();
    }
}

export function insideField(
    link: mut<Link>,
    owner: TypeId,
    path: PackedValue,
    logical: uint32,
    type: TypeId,
): PackedValue {
    design();
}

export function insideArray(link: mut<Link>, path: PackedValue, index: ExpressionId, type: TypeId): PackedValue {
    design();
}

export function storedField(
    link: mut<Link>,
    owner: TypeId,
    logical: uint32,
    field: ExpressionId,
    type: TypeId,
): ExpressionId | PackedValue {
    design();
}

export function updatePart(link: mut<Link>, path: PackedValue, type: Id<Type>, value: ExpressionId): ExpressionId {
    design();
}

export function packedLoan(link: mut<Link>, path: PackedValue, type: TypeId): ExpressionId {
    design();
}
