import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut } from "@platform/core";
import { scalarType } from "../../layout/shape.js";
import { concat } from "../../platform/format.js";
import { Binary, Builtin, type Expression, TextValue } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Arithmetic } from "@core/operations/compute";
import { opAdd, opSubtract, opMultiply, opBitAnd, opBitOr, opBitXor, opDivide, opRemainder } from "@syntax/tokens/operators";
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
    if (op.same(opDivide) || op.same(opRemainder)) {
        const type = scalarType(new Kind(row.domain));
        if (type === null) return null;
        const name = op.same(opRemainder) ? "::remainder" : row.policy.same(modeChecked) ? "::exact_divide" : "::wrapping_divide";
        path = concat("tsonic_runtime::number::", concat(type.name, name));
        args.append(left);
        args.append(right);
    } else {
        if (!op.same(opAdd) && !op.same(opSubtract) && !op.same(opMultiply)) return null;
        const method = op.same(opAdd) ? "checked_add" : op.same(opSubtract) ? "checked_sub" : "checked_mul";
        args.append(tree.expressions.add(new Binary(left, new BinaryOperator(method, true), right)));
    }
    args.append(tree.expressions.add(new TextValue(place, false)));
    const inputs = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(path, inputs, true));
}
