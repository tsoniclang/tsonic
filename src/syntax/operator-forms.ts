import { type SyntaxForm, formAdd, formAmpAssign, formAssign, formBitAnd, formBitOr, formBitXor,
    formComplement, formDivide, formFloatLiteral, formGreater, formGreaterEqual,
    formGroupedExpression, formIntegerLiteral, formLess, formLessEqual, formMinusAssign, formMultiply,
    formPercentAssign, formPipeAssign, formPlusAssign, formRemainder, formShiftLeft,
    formShiftLeftAssign, formShiftRight, formShiftRightAssign, formSlashAssign, formStarAssign, formSubtract,
    formUnaryMinus, formUnaryPlus, formXorAssign } from "./forms.js";
import { type Terminal, tokenAssign, tokenPlusAssign, tokenMinusAssign, tokenStarAssign, tokenSlashAssign,
    tokenPercentAssign, tokenXorAssign, tokenAmpAssign, tokenPipeAssign, tokenShiftLeftAssign,
    tokenShiftRightAssign } from "./terminals.js";
import { comparison, type NumericOperator, opAdd, opSubtract, opMultiply, opDivide, opRemainder, opBitAnd, opBitOr,
    opBitXor, opShiftLeft, opShiftRight, opLess, opLessEqual, opGreater, opGreaterEqual, opPositive, opNegate,
    opComplement } from "./operators.js";

export function assignment(token: Terminal): SyntaxForm | null {
    if (token.same(tokenAssign)) return formAssign;
    if (token.same(tokenPlusAssign)) return formPlusAssign;
    if (token.same(tokenMinusAssign)) return formMinusAssign;
    if (token.same(tokenStarAssign)) return formStarAssign;
    if (token.same(tokenSlashAssign)) return formSlashAssign;
    if (token.same(tokenPercentAssign)) return formPercentAssign;
    if (token.same(tokenXorAssign)) return formXorAssign;
    if (token.same(tokenAmpAssign)) return formAmpAssign;
    if (token.same(tokenPipeAssign)) return formPipeAssign;
    if (token.same(tokenShiftLeftAssign)) return formShiftLeftAssign;
    if (token.same(tokenShiftRightAssign)) return formShiftRightAssign;
    return null;
}

export function numericOperator(kind: SyntaxForm): NumericOperator | null {
    if (kind.same(formUnaryPlus)) return opPositive;
    if (kind.same(formUnaryMinus)) return opNegate;
    if (kind.same(formComplement)) return opComplement;
    if (kind.same(formAdd)) return opAdd;
    if (kind.same(formSubtract)) return opSubtract;
    if (kind.same(formMultiply)) return opMultiply;
    if (kind.same(formDivide)) return opDivide;
    if (kind.same(formRemainder)) return opRemainder;
    if (kind.same(formBitAnd)) return opBitAnd;
    if (kind.same(formBitOr)) return opBitOr;
    if (kind.same(formBitXor)) return opBitXor;
    if (kind.same(formShiftLeft)) return opShiftLeft;
    if (kind.same(formShiftRight)) return opShiftRight;
    if (kind.same(formLess)) return opLess;
    if (kind.same(formLessEqual)) return opLessEqual;
    if (kind.same(formGreater)) return opGreater;
    if (kind.same(formGreaterEqual)) return opGreaterEqual;
    return null;
}

export function numericSyntax(kind: SyntaxForm): boolean {
    if (kind.same(formIntegerLiteral) || kind.same(formFloatLiteral) || kind.same(formGroupedExpression)) return true;
    const operation = numericOperator(kind);
    return operation !== null && !comparison(operation);
}
