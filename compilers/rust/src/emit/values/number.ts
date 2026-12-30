import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, type mut } from "@platform/core";
import { smallLiteral } from "../../tree/literal.js";
import { numericType } from "../../layout/shape.js";
import { concat, decimal } from "../../platform/format.js";
import { Binary, Builtin, Cast, Method, Minus, Negated, type Expression, TextValue } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { modeWrapping, type NumericOperation, type NumericConversion } from "@types/domains/operators";
import {
    opPower,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opNegate,
    opPositive,
    opAdd,
    opSubtract,
    opMultiply,
    opBitAnd,
    opBitOr,
    opBitXor,
    opDivide,
    opRemainder,
} from "@syntax/tokens/operators";
import { signedInteger, widthOf } from "@types/domains/numbers";
import { domainBFloat16, domainFloat16, type NumericDomain } from "@names/declarations/standard";
import { floating } from "@types/domains/domains";
import {
    type Relation,
    relationEqual,
    relationGreater,
    relationGreaterEqual,
    relationLess,
    relationLessEqual,
} from "@types/domains/operators";
import {
    type BinaryOperator,
    rustLess,
    rustAtMost,
    rustGreater,
    rustAtLeast,
    rustEqual,
    rustDifferent,
    rustAnd,
    rustOr,
    rustXor,
    rustPlus,
    rustMinus,
    rustTimes,
    rustDivide,
    rustRemainder,
    rustWrappingAdd,
    rustWrappingSub,
    rustWrappingMul,
    rustPow,
    rustWrappingPow,
    rustPowf,
    rustWrappingShl,
    rustWrappingShr,
    rustWrappingDiv,
    rustWrappingRem,
    rustCheckedAdd,
    rustCheckedSub,
    rustCheckedPow,
    rustCheckedMul,
} from "../../tree/operator.js";

export function relation(which: Relation): BinaryOperator {
    if (which.same(relationLess)) {
        return rustLess;
    }
    if (which.same(relationLessEqual)) {
        return rustAtMost;
    }
    if (which.same(relationGreater)) {
        return rustGreater;
    }
    if (which.same(relationGreaterEqual)) {
        return rustAtLeast;
    }
    return which.same(relationEqual) ? rustEqual : rustDifferent;
}

export function arithmetic(row: NumericOperation): BinaryOperator | null {
    const op = row.operator;
    const whole = !floating(row.domain);
    const modular = row.policy.same(modeWrapping);
    if (op.same(opBitAnd)) {
        return rustAnd;
    }
    if (op.same(opBitOr)) {
        return rustOr;
    }
    if (op.same(opBitXor)) {
        return rustXor;
    }
    if (op.same(opPower)) {
        return whole ? (modular ? rustWrappingPow : rustPow) : rustPowf;
    }
    if (op.same(opShiftLeft)) {
        return rustWrappingShl;
    }
    if (op.same(opShiftRight)) {
        return rustWrappingShr;
    }
    if (whole && op.same(opDivide)) {
        return rustWrappingDiv;
    }
    if (whole && op.same(opRemainder)) {
        return rustWrappingRem;
    }
    if (op.same(opAdd)) {
        return modular ? rustWrappingAdd : rustPlus;
    }
    if (op.same(opSubtract)) {
        return modular ? rustWrappingSub : rustMinus;
    }
    if (op.same(opMultiply)) {
        return modular ? rustWrappingMul : rustTimes;
    }
    if (!whole && op.same(opDivide)) {
        return rustDivide;
    }
    if (!whole && op.same(opRemainder)) {
        return rustRemainder;
    }
    return null;
}

// The checked body determines whether this operation needs a failure edge.
export function checked(
    tree: mut<Tree>,
    row: NumericOperation,
    left: Id<Expression>,
    right: Id<Expression>,
    place: string,
): Id<Expression> | null {
    const op = row.operator;
    if (floating(row.domain)) {
        return null;
    }
    let args = new IdList<Expression>();
    let path = "tsonic_runtime::number::checked";
    if (
        op.same(opDivide) ||
        op.same(opRemainder) ||
        op.same(opShiftLeft) ||
        op.same(opShiftRight) ||
        op.same(opShiftRightUnsigned)
    ) {
        const type = numericType(row.domain);
        if (type === null) {
            return null;
        }
        const name = operationName(row);
        path = concat("tsonic_runtime::number::", concat(type.name, name));
        args.append(left);
        args.append(right);
    } else {
        if (!op.same(opAdd) && !op.same(opSubtract) && !op.same(opMultiply) && !op.same(opPower)) {
            return null;
        }
        const method = op.same(opAdd)
            ? rustCheckedAdd
            : op.same(opSubtract)
              ? rustCheckedSub
              : op.same(opPower)
                ? rustCheckedPow
                : rustCheckedMul;
        args.append(tree.expressions.add(new Binary(left, method, right)));
    }
    args.append(tree.expressions.add(new TextValue(place, false)));
    const inputs = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(path, inputs, true));
}

function operationName(row: NumericOperation): string {
    const op = row.operator;
    if (op.same(opRemainder)) {
        return "::remainder";
    }
    if (op.same(opShiftRight)) {
        return "::right";
    }
    if (op.same(opShiftRightUnsigned)) {
        return "::unsigned_right";
    }
    if (op.same(opShiftLeft)) {
        return "::left::<false>";
    }
    return "::divide::<false>";
}

function small(domain: NumericDomain): boolean {
    return domain.same(domainFloat16) || domain.same(domainBFloat16);
}

function invoke(tree: mut<Tree>, name: string, value: Id<Expression>, place: string | null): Id<Expression> {
    let args = new IdList<Expression>();
    args.append(value);
    if (place !== null) {
        args.append(tree.expressions.add(new TextValue(place, false)));
    }
    const run = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(name, run, place !== null));
}

export function single(tree: mut<Tree>, row: NumericOperation, value: Id<Expression>): Id<Expression> {
    if (row.operator.same(opPositive)) {
        return value;
    }
    if (!row.operator.same(opNegate)) {
        return tree.expressions.add(new Negated(value));
    }
    if (row.policy.same(modeWrapping)) {
        return tree.expressions.add(new Method(value, "wrapping_neg"));
    }
    if (floating(row.domain) || signedInteger(row.domain)) {
        return tree.expressions.add(new Minus(value));
    }
    const type = numericType(row.domain);
    if (type === null) {
        throw new Error("Expected an unsigned integer type");
    }
    const zero = tree.expressions.add(smallLiteral(type, 0));
    return tree.expressions.add(new Binary(zero, rustMinus, value));
}

export function convert(
    tree: mut<Tree>,
    row: NumericConversion,
    value: Id<Expression>,
    place: string,
    fails: boolean,
): Id<Expression> | null {
    if (row.from.same(row.to)) {
        return value;
    }
    const to = numericType(row.to);
    if (to === null) {
        return null;
    }
    let source = value;
    if (small(row.from)) {
        source = tree.expressions.add(new Method(value, "to_f64"));
    }
    if (small(row.to)) {
        if (!floating(row.from) && widthOf(row.from) < 64) {
            source = tree.expressions.add(new Cast(value, signedInteger(row.from) ? "i64" : "u64"));
        }
        return invoke(tree, concat(to.name, "::from"), source, null);
    }
    if (!fails) {
        return tree.expressions.add(new Cast(source, to.name));
    }
    if (!floating(row.from)) {
        return invoke(tree, "tsonic_runtime::number::convert", source, place);
    }
    const widened = tree.expressions.add(new Cast(source, "f64"));
    return invoke(tree, concat("tsonic_runtime::number::", concat(to.name, "::from_float")), widened, place);
}

// A signed value with a statically valid count. Unsigned domains already use ordinary right shift.
export function logicalRight(
    tree: mut<Tree>,
    row: NumericOperation,
    left: Id<Expression>,
    right: Id<Expression>,
): Id<Expression> {
    const width = decimal(widthOf(row.domain));
    const bits = tree.expressions.add(new Cast(left, concat("u", width)));
    const shifted = tree.expressions.add(new Binary(bits, rustWrappingShr, right));
    return tree.expressions.add(new Cast(shifted, concat("i", width)));
}
