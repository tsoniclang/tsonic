import { type SyntaxForm, formAdd, formBitAnd, formBitOr, formBitXor, formComplement, formDivide, formGreater,
    formGreaterEqual, formLess, formLessEqual, formMultiply, formRemainder, formShiftLeft, formShiftRight,
    formSubtract, formUnaryMinus, formUnaryPlus } from "./forms.js";
import { type NumericOperator, opAdd, opSubtract, opMultiply, opDivide, opRemainder, opBitAnd, opBitOr,
    opBitXor, opShiftLeft, opShiftRight, opLess, opLessEqual, opGreater, opGreaterEqual, opPositive, opNegate,
    opComplement } from "./operators.js";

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
