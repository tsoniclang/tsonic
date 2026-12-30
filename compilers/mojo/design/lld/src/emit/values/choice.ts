import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../../tree/type.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function nativeChoice(link: Link, type: TypeId): boolean {
    design();
}

export function recordChoice(link: Link, type: TypeId): boolean {
    design();
}

export function choiceArm(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    design();
}

export function choiceType(link: mut<Link>, type: TypeId): Id<Type> {
    design();
}

export function makeChoice(link: mut<Link>, type: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function testChoice(link: mut<Link>, union: TypeId, value: ExpressionId, arm: TypeId): ExpressionId {
    design();
}

export function readChoice(link: mut<Link>, union: TypeId, value: ExpressionId, arm: TypeId): ExpressionId {
    design();
}

export function presentChoice(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    design();
}
