import { type SyntaxForm, formAdd, formArrow, formAwait, formBitAnd, formBitOr, formBitXor, formCall,
    formCoalesce, formComplement, formConditional, formConstruct, formDivide, formGreater, formGreaterEqual,
    formGroupedExpression, formIndex, formLess, formLessEqual, formLogicalAnd, formLogicalNot, formLogicalOr,
    formMultiply, formRemainder, formShiftLeft, formShiftRight, formStrictEqual, formStrictNotEqual,
    formSubtract, formUnaryMinus, formUnaryPlus } from "./forms.js";
import { type Terminal, tokenAmp, tokenAnd, tokenBang, tokenCoalesce, tokenEqual, tokenGreater,
    tokenGreaterEqual, tokenLParen, tokenLess, tokenLessEqual, tokenMinus, tokenNotEqual, tokenOr,
    tokenPercent, tokenPipe, tokenPlus, tokenShiftLeft, tokenShiftRight, tokenSlash, tokenStar, tokenTilde,
    tokenXor } from "./terminals.js";
import { Error, type uint32 } from "../platform/core.js";
import { keyword } from "./grammar.js";
import type { Scanner } from "./scan.js";

export function binary(kind: Terminal): SyntaxForm | null {
    if (kind.same(tokenPlus)) return formAdd;
    if (kind.same(tokenMinus)) return formSubtract;
    if (kind.same(tokenStar)) return formMultiply;
    if (kind.same(tokenSlash)) return formDivide;
    if (kind.same(tokenPercent)) return formRemainder;
    if (kind.same(tokenPipe)) return formBitOr;
    if (kind.same(tokenAmp)) return formBitAnd;
    if (kind.same(tokenXor)) return formBitXor;
    if (kind.same(tokenShiftLeft)) return formShiftLeft;
    if (kind.same(tokenShiftRight)) return formShiftRight;
    if (kind.same(tokenLess)) return formLess;
    if (kind.same(tokenLessEqual)) return formLessEqual;
    if (kind.same(tokenGreater)) return formGreater;
    if (kind.same(tokenGreaterEqual)) return formGreaterEqual;
    if (kind.same(tokenEqual)) return formStrictEqual;
    if (kind.same(tokenNotEqual)) return formStrictNotEqual;
    if (kind.same(tokenAnd)) return formLogicalAnd;
    if (kind.same(tokenOr)) return formLogicalOr;
    if (kind.same(tokenCoalesce)) return formCoalesce;
    return null;
}

export function priority(form: SyntaxForm): uint32 {
    if (form.same(formConstruct) || form.same(formCall) || form.same(formIndex) || form.same(formGroupedExpression)) return 0;
    if (form.same(formArrow) || form.same(formConditional)) return 1;
    if (form.same(formCoalesce) || form.same(formLogicalOr)) return 2;
    if (form.same(formLogicalAnd)) return 3;
    if (form.same(formBitOr)) return 4;
    if (form.same(formBitXor)) return 5;
    if (form.same(formBitAnd)) return 6;
    if (form.same(formStrictEqual) || form.same(formStrictNotEqual)) return 7;
    if (form.same(formLess) || form.same(formLessEqual) || form.same(formGreater) || form.same(formGreaterEqual)) return 8;
    if (form.same(formShiftLeft) || form.same(formShiftRight)) return 9;
    if (form.same(formAdd) || form.same(formSubtract)) return 10;
    if (form.same(formMultiply) || form.same(formDivide) || form.same(formRemainder)) return 11;
    if (form.same(formComplement) || form.same(formUnaryPlus) || form.same(formUnaryMinus)
        || form.same(formAwait) || form.same(formLogicalNot)) return 12;
    throw new Error("Expected expression operator");
}

export function prefix(scanner: Scanner): SyntaxForm | null {
    if (keyword(scanner, "await")) return formAwait;
    const kind = scanner.kind();
    if (kind.same(tokenLParen)) return formGroupedExpression;
    if (kind.same(tokenBang)) return formLogicalNot;
    if (kind.same(tokenTilde)) return formComplement;
    if (kind.same(tokenPlus)) return formUnaryPlus;
    if (kind.same(tokenMinus)) return formUnaryMinus;
    return null;
}

export function allowsArrow(open: SyntaxForm | null): boolean {
    return open === null || priority(open) <= 1;
}

function logical(form: SyntaxForm): boolean {
    return form.same(formLogicalOr) || form.same(formLogicalAnd);
}

export function mixedCoalescing(top: SyntaxForm, next: SyntaxForm): boolean {
    return (top.same(formCoalesce) && logical(next)) || (next.same(formCoalesce) && logical(top));
}
