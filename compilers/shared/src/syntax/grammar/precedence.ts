import {
    AssignmentOperator,
    UnaryOperator,
    unaryAwait,
    unaryGroupedExpression,
    unaryLogicalNot,
    unaryComplement,
    unaryPlus,
    unaryMinus,
    BinaryOperator,
    binaryAdd,
    binarySubtract,
    binaryMultiply,
    binaryDivide,
    binaryRemainder,
    binaryBitAnd,
    binaryBitOr,
    binaryBitXor,
    binaryShiftLeft,
    binaryShiftRight,
    binaryLess,
    binaryLessEqual,
    binaryGreater,
    binaryGreaterEqual,
    binaryCoalesce,
    binaryLogicalAnd,
    binaryLogicalOr,
    binaryStrictEqual,
    binaryStrictNotEqual,
    binaryPower,
    binaryShiftRightUnsigned,
} from "../tokens/operation-roles.js";
import type { NodeKind } from "../../platform/vocabulary.js";
import type { Child, Siblings } from "../nodes/children.js";
import type { FunctionModifier } from "../tokens/modifier.js";
import {
    type Terminal,
    tokenAmp,
    tokenAnd,
    tokenBang,
    tokenCoalesce,
    tokenEqual,
    tokenGreater,
    tokenGreaterEqual,
    tokenLParen,
    tokenLess,
    tokenLessEqual,
    tokenMinus,
    tokenNotEqual,
    tokenOr,
    tokenPercent,
    tokenPipe,
    tokenPlus,
    tokenShiftLeft,
    tokenShiftRight,
    tokenSlash,
    tokenStar,
    tokenTilde,
    tokenXor,
    tokenPower,
    tokenShiftRightUnsigned,
} from "../tokens/terminals.js";
import { is, Error, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { keyword } from "./grammar.js";
import type { Scanner } from "../tokens/scan.js";

class Delimiter implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: Delimiter): boolean {
        return this.label === other.label;
    }
}

export class CallHead implements ImplicitlyCopyable {
    readonly types: Child | null;

    constructor(types: Child | null) {
        this.types = types;
    }
}

export class ArrowHead implements ImplicitlyCopyable {
    readonly parameters: Siblings;
    readonly annotation: Child | null;
    readonly suspension: FunctionModifier | null;

    constructor(parameters: Siblings, annotation: Child | null, suspension: FunctionModifier | null) {
        this.parameters = parameters;
        this.annotation = annotation;
        this.suspension = suspension;
    }
}

export const openConstruct = new Delimiter("Construct");
export const openArray = new Delimiter("ArrayLiteral");
export const openSpread = new Delimiter("Spread");
export const openRecord = new Delimiter("RecordLiteral");
export const openField = new Delimiter("FieldValue");
export const openTemplate = new Delimiter("Template");
export const openIndex = new Delimiter("Index");
export const openConditional = new Delimiter("Conditional");
export type Operation = AssignmentOperator | UnaryOperator | BinaryOperator | Delimiter | CallHead | ArrowHead;

export function matches(operation: Operation, delimiter: Delimiter): boolean {
    return is<Delimiter>(operation) && operation.same(delimiter);
}

export function binary(kind: Terminal): BinaryOperator | null {
    if (kind.same(tokenPlus)) {
        return binaryAdd;
    }
    if (kind.same(tokenMinus)) {
        return binarySubtract;
    }
    if (kind.same(tokenStar)) {
        return binaryMultiply;
    }
    if (kind.same(tokenSlash)) {
        return binaryDivide;
    }
    if (kind.same(tokenPercent)) {
        return binaryRemainder;
    }
    if (kind.same(tokenPower)) {
        return binaryPower;
    }
    if (kind.same(tokenPipe)) {
        return binaryBitOr;
    }
    if (kind.same(tokenAmp)) {
        return binaryBitAnd;
    }
    if (kind.same(tokenXor)) {
        return binaryBitXor;
    }
    if (kind.same(tokenShiftLeft)) {
        return binaryShiftLeft;
    }
    if (kind.same(tokenShiftRight)) {
        return binaryShiftRight;
    }
    if (kind.same(tokenShiftRightUnsigned)) {
        return binaryShiftRightUnsigned;
    }
    if (kind.same(tokenLess)) {
        return binaryLess;
    }
    if (kind.same(tokenLessEqual)) {
        return binaryLessEqual;
    }
    if (kind.same(tokenGreater)) {
        return binaryGreater;
    }
    if (kind.same(tokenGreaterEqual)) {
        return binaryGreaterEqual;
    }
    if (kind.same(tokenEqual)) {
        return binaryStrictEqual;
    }
    if (kind.same(tokenNotEqual)) {
        return binaryStrictNotEqual;
    }
    if (kind.same(tokenAnd)) {
        return binaryLogicalAnd;
    }
    if (kind.same(tokenOr)) {
        return binaryLogicalOr;
    }
    if (kind.same(tokenCoalesce)) {
        return binaryCoalesce;
    }
    return null;
}

export function priority(form: Operation): uint32 {
    if (is<CallHead>(form)) {
        return 0;
    }
    if (is<ArrowHead | AssignmentOperator>(form)) {
        return 1;
    }
    if (is<Delimiter>(form)) {
        return form.same(openConditional) ? 1 : 0;
    }
    if (is<UnaryOperator>(form)) {
        return form.same(unaryGroupedExpression) ? 0 : 12;
    }
    if (form.same(binaryCoalesce) || form.same(binaryLogicalOr)) {
        return 2;
    }
    if (form.same(binaryLogicalAnd)) {
        return 3;
    }
    if (form.same(binaryBitOr)) {
        return 4;
    }
    if (form.same(binaryBitXor)) {
        return 5;
    }
    if (form.same(binaryBitAnd)) {
        return 6;
    }
    if (form.same(binaryStrictEqual) || form.same(binaryStrictNotEqual)) {
        return 7;
    }
    if (
        form.same(binaryLess) ||
        form.same(binaryLessEqual) ||
        form.same(binaryGreater) ||
        form.same(binaryGreaterEqual)
    ) {
        return 8;
    }
    if (form.same(binaryShiftLeft) || form.same(binaryShiftRight) || form.same(binaryShiftRightUnsigned)) {
        return 9;
    }
    if (form.same(binaryAdd) || form.same(binarySubtract)) {
        return 10;
    }
    if (form.same(binaryMultiply) || form.same(binaryDivide) || form.same(binaryRemainder)) {
        return 11;
    }
    if (form.same(binaryPower)) {
        return 13;
    }
    throw new Error("Expected expression operator");
}

export function prefix(scanner: Scanner): UnaryOperator | null {
    if (keyword(scanner, "await")) {
        return unaryAwait;
    }
    const kind = scanner.kind();
    if (kind.same(tokenLParen)) {
        return unaryGroupedExpression;
    }
    if (kind.same(tokenBang)) {
        return unaryLogicalNot;
    }
    if (kind.same(tokenTilde)) {
        return unaryComplement;
    }
    if (kind.same(tokenPlus)) {
        return unaryPlus;
    }
    if (kind.same(tokenMinus)) {
        return unaryMinus;
    }
    return null;
}

export function allowsArrow(open: Operation | null): boolean {
    return open === null || priority(open) <= 1;
}

function logical(form: BinaryOperator): boolean {
    return form.same(binaryLogicalOr) || form.same(binaryLogicalAnd);
}

// `-a ** b` does not say what is negative.
export function signedPower(top: Operation, next: BinaryOperator): boolean {
    return next.same(binaryPower) && is<UnaryOperator>(top) && !top.same(unaryGroupedExpression);
}

export function mixedCoalescing(top: Operation, next: BinaryOperator): boolean {
    if (!is<BinaryOperator>(top)) {
        return false;
    }
    return (top.same(binaryCoalesce) && logical(next)) || (next.same(binaryCoalesce) && logical(top));
}
