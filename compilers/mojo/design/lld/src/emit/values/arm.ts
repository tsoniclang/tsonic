import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { type LoanForm } from "../../layout/loan.js";
import { type ExpressionId } from "../frame/expression.js";
import { type Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";

export function inUnion(link: mut<Link>, union: TypeId, parts: ExpressionId): ExpressionId {
    design();
}

export function copiedArm(link: mut<Link>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    design();
}

export function noArm(link: mut<Link>): ExpressionId {
    design();
}

export function typedNumber(link: mut<Link>, arm: TypeId): ExpressionId {
    design();
}

export function armOut(link: mut<Link>, union: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function widenValue(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function someValue(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function missingValue(link: mut<Link>, to: TypeId): ExpressionId {
    design();
}

export function maybeValue(
    frame: mut<Frame>,
    from: TypeId,
    to: TypeId,
    there: ExpressionId,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Convert an owner to its native read representation once. An indirect optional lends the present payload. A tagged owner lends its fields. An arm already represented by value needs no operation. */
export function lentValue(link: mut<Link>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    design();
}
