import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut } from "@platform/core";
import { scalarType } from "../../layout/shape.js";
import { concat, decimal } from "../../platform/format.js";
import { Binary, Builtin, Cast, Method, Minus, Negated, type Expression, TextValue } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Arithmetic, Convert, Unary } from "@core/operations/compute";
import { opPower, opShiftLeft, opShiftRight, opShiftRightUnsigned, opNegate, opPositive, opAdd, opSubtract, opMultiply, opBitAnd, opBitOr, opBitXor, opDivide, opRemainder } from "@syntax/tokens/operators";
import { signedInteger, widthOf } from "@types/domains/numbers";
import { domainBFloat16, domainFloat16, type NumericDomain } from "@names/declarations/standard";
import { floating, Kind } from "@types/domains/domains";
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
    if (op.same(opPower)) {
        if (small(row.domain)) return null;
        return new BinaryOperator(whole ? "wrapping_pow" : "powf", true);
    }
    if (op.same(opShiftLeft)) return new BinaryOperator("wrapping_shl", true);
    if (op.same(opShiftRight)) return new BinaryOperator("wrapping_shr", true);
    if (whole && op.same(opDivide)) return new BinaryOperator("wrapping_div", true);
    if (whole && op.same(opRemainder)) return new BinaryOperator("wrapping_rem", true);
    if (op.same(opAdd)) return new BinaryOperator(whole ? "wrapping_add" : "+", whole);
    if (op.same(opSubtract)) return new BinaryOperator(whole ? "wrapping_sub" : "-", whole);
    if (op.same(opMultiply)) return new BinaryOperator(whole ? "wrapping_mul" : "*", whole);
    if (!whole && op.same(opDivide)) return new BinaryOperator("/", false);
    if (!whole && op.same(opRemainder)) return new BinaryOperator("%", false);
    return null;
}

// The checked body determines whether this operation needs a failure edge.
export function checked(tree: mut<Tree>, row: Arithmetic, left: Id<Expression>, right: Id<Expression>, place: string): Id<Expression> | null {
    const op = row.operator;
    if (floating(row.domain)) return null;
    let args = new IdList<Expression>();
    let path = "tsonic_runtime::number::checked";
    if (op.same(opDivide) || op.same(opRemainder) || op.same(opShiftLeft) || op.same(opShiftRight) || op.same(opShiftRightUnsigned)) {
        const type = scalarType(new Kind(row.domain));
        if (type === null) return null;
        const name = operationName(row);
        path = concat("tsonic_runtime::number::", concat(type.name, name));
        args.append(left);
        args.append(right);
    } else {
        if (!op.same(opAdd) && !op.same(opSubtract) && !op.same(opMultiply) && !op.same(opPower)) return null;
        const method = op.same(opAdd) ? "checked_add" : op.same(opSubtract) ? "checked_sub" : op.same(opPower) ? "checked_pow" : "checked_mul";
        args.append(tree.expressions.add(new Binary(left, new BinaryOperator(method, true), right)));
    }
    args.append(tree.expressions.add(new TextValue(place, false)));
    const inputs = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(path, inputs, true));
}

function operationName(row: Arithmetic): string {
    const op = row.operator;
    if (op.same(opRemainder)) return "::remainder";
    if (op.same(opShiftRight)) return "::right";
    if (op.same(opShiftRightUnsigned)) return "::unsigned_right";
    if (op.same(opShiftLeft)) return row.policy.same(modeChecked) ? "::left::<true>" : "::left::<false>";
    return row.policy.same(modeChecked) ? "::divide::<true>" : "::divide::<false>";
}

function small(domain: NumericDomain): boolean { return domain.same(domainFloat16) || domain.same(domainBFloat16); }

function invoke(tree: mut<Tree>, name: string, value: Id<Expression>, place: string | null): Id<Expression> {
    let args = new IdList<Expression>();
    args.append(value);
    if (place !== null) args.append(tree.expressions.add(new TextValue(place, false)));
    const run = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(name, run, place !== null));
}

export function single(tree: mut<Tree>, row: Unary, value: Id<Expression>, place: string): Id<Expression> {
    if (row.operator.same(opPositive)) return value;
    if (!row.operator.same(opNegate)) return tree.expressions.add(new Negated(value));
    if (floating(row.domain)) return tree.expressions.add(new Minus(value));
    if (!row.fails) return tree.expressions.add(new Method(value, "wrapping_neg"));
    const checked = tree.expressions.add(new Method(value, "checked_neg"));
    return invoke(tree, "tsonic_runtime::number::checked", checked, place);
}

export function convert(tree: mut<Tree>, row: Convert, value: Id<Expression>, place: string): Id<Expression> | null {
    if (row.from.same(row.to)) return value;
    const to = scalarType(new Kind(row.to));
    if (to === null) return null;
    let source = value;
    if (small(row.from)) source = tree.expressions.add(new Method(value, "to_f64"));
    if (small(row.to)) {
        if (!floating(row.from)) source = tree.expressions.add(new Cast(value, signedInteger(row.from) ? "i64" : "u64"));
        return invoke(tree, concat(to.name, "::from"), source, null);
    }
    if (!row.fails) return tree.expressions.add(new Cast(source, to.name));
    if (!floating(row.from)) return invoke(tree, "tsonic_runtime::number::convert", source, place);
    const widened = tree.expressions.add(new Cast(source, "f64"));
    return invoke(tree, concat("tsonic_runtime::number::", concat(to.name, "::from_float")), widened, place);
}

// A signed value with a statically valid count. Unsigned domains already use ordinary right shift.
export function logicalRight(tree: mut<Tree>, row: Arithmetic, left: Id<Expression>, right: Id<Expression>): Id<Expression> {
    const width = decimal(widthOf(row.domain));
    const bits = tree.expressions.add(new Cast(left, concat("u", width)));
    const shifted = tree.expressions.add(new Binary(bits, new BinaryOperator("wrapping_shr", true), right));
    return tree.expressions.add(new Cast(shifted, concat("i", width)));
}
