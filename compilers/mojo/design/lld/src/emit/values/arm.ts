/** [lld] A text widened to an owned optional must have the optional type even in a temporary without contextual typing. A subsequent read tests presence and projects the text exactly once. */
/** [lld] Construct a present read optional from the span at its byte origin. Keep ownership explicit when constructing an owned optional. */
/** [lld] Before borrowing the payload of a computed optional, give its owner a home when the expression has no storage. Preserve a projection of an existing place. A text option tests and projects the same evaluated expression. */
/** [lld] Convert an optional owner to an optional span by testing for presence before lending the bytes. The reverse conversion constructs a String only on the present branch. Keep a nontrivial operand in a single save. */
/** [lld] Use the source union for inspecting a tag and the destination union for constructing one. A raw carrier can only be reused under identical encodings. */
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

/** [lld] Copy a projected read into an owned value. Pass implicit scalars as values, construct String from a span or static bytes, and use the native copy method for other payloads. */
export function copyValue(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function copyLoan(frame: mut<Frame>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    design();
}
export function copiedArm(link: mut<Link>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    design();
}

export function noArm(link: mut<Link>): ExpressionId {
    design();
}

export function typedNumber(link: mut<Link>, union: TypeId, arm: TypeId): ExpressionId {
    design();
}

export function armOut(link: mut<Link>, union: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function widenValue(
    link: mut<Link>,
    from: TypeId,
    to: TypeId,
    value: ExpressionId,
    declared: TypeId | null,
): ExpressionId {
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
export function readLoan(frame: mut<Frame>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    design();
}
/** [lld] A literal absence delivered straight to a call needs the native empty optional of the read arm. No payload is accessed and there is no loan. Give the empty value its type even when the receiving input has an inferred origin. */
export function lentValue(link: mut<Link>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    design();
}
