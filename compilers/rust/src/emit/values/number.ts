import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { NumericBits } from "@platform/bits";
import { type OpenForm, type OpenNumber } from "@types/builtins/open-numbers";
import type { TypeRow } from "@types/rows/type-rows";
import { Error, is, move, type owned, type mut } from "@platform/core";
import { Type } from "../../tree/type.js";
import { smallLiteral, Literal } from "../../tree/literal.js";
import { numericType } from "../../layout/shape.js";
import { concat, decimal } from "../../platform/format.js";
import { Binary, Builtin, Cast, Method, Minus, Negated, type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { modeWrapping, type NumericOperation, type NumericConversion } from "@types/domains/operators";
import {
    type NumericOperator,
    opComplement,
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
import {
    domainBFloat16,
    domainFloat16,
    domainFloat32,
    domainFloat64,
    domainUInt128,
    type NumericDomain,
} from "@names/declarations/standard";
import { floating, kindUInt128 } from "@types/domains/domains";
import {
    type Relation,
    relationEqual,
    relationNotEqual,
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

function invoke(tree: mut<Tree>, name: string, value: Id<Expression>, fails: boolean): Id<Expression> {
    let args = new IdList<Expression>();
    args.append(value);
    const run = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(name, run, fails));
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
        return invoke(tree, concat(to.name, "::from"), source, false);
    }
    if (!fails) {
        return tree.expressions.add(new Cast(source, to.name));
    }
    if (!floating(row.from)) {
        return invoke(tree, "tsonic_runtime::number::convert", source, true);
    }
    const widened = tree.expressions.add(new Cast(source, "f64"));
    return invoke(tree, concat("tsonic_runtime::number::", concat(to.name, "::from_float")), widened, true);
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

export class NumericRule {
    readonly bound: string | null;
    readonly binary: BinaryOperator | null;
    readonly method: string | null;
    readonly checked: boolean;

    constructor(
        bound: owned<string | null>,
        binary: BinaryOperator | null,
        method: owned<string | null>,
        checked: boolean,
    ) {
        this.bound = move(bound);
        this.binary = binary;
        this.method = move(method);
        this.checked = checked;
    }
}

function nativeBinary(name: string, left: string, op: BinaryOperator): NumericRule {
    const bound = concat("std::ops::", concat(name, concat("<Output = ", concat(left, ">"))));
    return new NumericRule(bound, op, null, false);
}

function numericMethod(name: string, method: string, checked: boolean): NumericRule {
    const path = concat("tsonic_runtime::number::", name);
    const call = concat(path, concat("::", method));
    return new NumericRule(path, null, call, checked);
}

export function numericRule(form: OpenForm, left: string, right: string | null): NumericRule {
    if (is<Id<TypeRow>>(form)) {
        if (right === null) {
            throw new Error("A conversion requires its destination");
        }
        const bound = concat("tsonic_runtime::number::Convert<", concat(right, ">"));
        const method = concat("tsonic_runtime::number::Convert::<", concat(right, ">::into_number"));
        return new NumericRule(bound, null, method, true);
    }
    if (is<Relation>(form)) {
        const compare = relation(form);
        const equality = form.same(relationEqual) || form.same(relationNotEqual);
        return new NumericRule(equality ? "PartialEq" : "PartialOrd", compare, null, false);
    }
    if (!is<NumericOperator>(form)) {
        const op = form.operator;
        if (op.same(opAdd)) {
            return numericMethod("Modular", "add", false);
        }
        if (op.same(opSubtract)) {
            return numericMethod("Modular", "subtract", false);
        }
        if (op.same(opMultiply)) {
            return numericMethod("Modular", "multiply", false);
        }
        if (op.same(opPower)) {
            return numericMethod("Modular", "power", false);
        }
        if (op.same(opNegate)) {
            return numericMethod("Modular", "negative", false);
        }
        throw new Error("Unknown wrapping operation");
    }
    if (form.same(opPositive)) {
        return new NumericRule(null, null, null, false);
    }
    if (form.same(opComplement)) {
        return new NumericRule(concat("std::ops::Not<Output = ", concat(left, ">")), null, null, false);
    }
    if (form.same(opNegate)) {
        return numericMethod("Negative", "negative", false);
    }
    if (form.same(opPower)) {
        if (right === null) {
            throw new Error("Missing exponent type");
        }
        return new NumericRule(
            concat("tsonic_runtime::number::Power<", concat(right, ">")),
            null,
            "tsonic_runtime::number::Power::power",
            false,
        );
    }
    if (form.same(opAdd)) {
        return nativeBinary("Add", left, rustPlus);
    }
    if (form.same(opSubtract)) {
        return nativeBinary("Sub", left, rustMinus);
    }
    if (form.same(opMultiply)) {
        return nativeBinary("Mul", left, rustTimes);
    }
    if (form.same(opBitAnd)) {
        return nativeBinary("BitAnd", left, rustAnd);
    }
    if (form.same(opBitOr)) {
        return nativeBinary("BitOr", left, rustOr);
    }
    if (form.same(opBitXor)) {
        return nativeBinary("BitXor", left, rustXor);
    }
    if (form.same(opDivide) || form.same(opRemainder)) {
        return numericMethod("Quotient", form.same(opDivide) ? "divide" : "remainder", true);
    }
    if (form.same(opShiftLeft) || form.same(opShiftRight) || form.same(opShiftRightUnsigned)) {
        const method = form.same(opShiftLeft) ? "left" : form.same(opShiftRight) ? "right" : "unsigned_right";
        return numericMethod("Shift", method, true);
    }
    throw new Error("Missing native Rust numeric operation");
}

export function writtenNumber(tree: mut<Tree>, number: OpenNumber, destination: string): Id<Expression> {
    let inputs = new IdList<Expression>();
    const whole = number.value(domainUInt128);
    const integer = whole.kind.same(kindUInt128) ? whole.bits : new NumericBits(0, 0, 0, 0);
    inputs.append(tree.expressions.add(new Literal(new Type("u128", null, null, null), integer)));
    const half = new Type("u16", null, null, null);
    inputs.append(tree.expressions.add(new Literal(half, number.value(domainFloat16).bits)));
    inputs.append(tree.expressions.add(new Literal(half, number.value(domainBFloat16).bits)));
    inputs.append(
        tree.expressions.add(new Literal(new Type("u32", null, null, null), number.value(domainFloat32).bits)),
    );
    inputs.append(
        tree.expressions.add(new Literal(new Type("u64", null, null, null), number.value(domainFloat64).bits)),
    );
    const path = concat("<", concat(destination, " as tsonic_runtime::number::Literal>::literal"));
    const run = tree.expressions.run(inputs);
    return tree.expressions.add(new Builtin(path, run, false));
}

export function lengthValue(tree: mut<Tree>, length: Id<Expression>): Id<Expression> {
    return tree.expressions.add(new Cast(length, "u32"));
}
