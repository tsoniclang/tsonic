import type { Arithmetic } from "@core/operations/compute";
import { opAdd, opSubtract, opMultiply, opBitAnd, opBitOr, opBitXor, opDivide, opRemainder } from "@syntax/tokens/operators";
import { floating } from "@types/domains/domains";
import { modeChecked, type Relation, relationEqual, relationGreater, relationGreaterEqual, relationLess,
    relationLessEqual } from "@types/domains/operators";
import { BinaryOperator } from "../../tree/operator.js";

export function relation(which: Relation): BinaryOperator {
    if (which.same(relationLess)) return new BinaryOperator("<", false);
    if (which.same(relationLessEqual)) return new BinaryOperator("<=", false);
    if (which.same(relationGreater)) return new BinaryOperator(">", false);
    if (which.same(relationGreaterEqual)) return new BinaryOperator(">=", false);
    return new BinaryOperator(which.same(relationEqual) ? "==" : "!=", false);
}

export function arithmetic(row: Arithmetic): BinaryOperator | null {
    const op = row.operator;
    const whole = !floating(row.domain);
    if (op.same(opBitAnd)) return new BinaryOperator("&", false);
    if (op.same(opBitOr)) return new BinaryOperator("|", false);
    if (op.same(opBitXor)) return new BinaryOperator("^", false);
    if (whole && row.policy.same(modeChecked)) return null;
    if (op.same(opAdd)) return new BinaryOperator(whole ? "wrapping_add" : "+", whole);
    if (op.same(opSubtract)) return new BinaryOperator(whole ? "wrapping_sub" : "-", whole);
    if (op.same(opMultiply)) return new BinaryOperator(whole ? "wrapping_mul" : "*", whole);
    if (!whole && op.same(opDivide)) return new BinaryOperator("/", false);
    if (!whole && op.same(opRemainder)) return new BinaryOperator("%", false);
    return null;
}
