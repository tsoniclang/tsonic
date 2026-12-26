import type { OperationId } from "@core/operations/operation";
import type { Verified } from "@core/bodies/verified";
import { Arithmetic, Compare, Convert, Not, Unary } from "@core/operations/compute";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Binary, Negated } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { operand } from "../slots/operand.js";
import { placeText } from "../frame/link.js";
import { opShiftRightUnsigned } from "@syntax/tokens/operators";
import { logicalRight, arithmetic, checked, convert, relation, single } from "../values/number.js";

export function compute(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, id: OperationId): Assign | null {
    const operation = code.body.rows.operations.at(id);
    const row = operation.operation;
    if (is<Unary>(row) || is<Convert>(row)) {
        const value = operand(tree, frame, program, code, row.operand);
        if (value === null) return null;
        const place = placeText(program, operation.origin);
        const expression = is<Unary>(row) ? single(tree, row, value, place) : convert(tree, row, value, place);
        if (expression === null) return null;
        return new Assign(frame.name(row.result), expression);
    }
    if (is<Not>(row)) {
        const value = operand(tree, frame, program, code, row.operand);
        if (value === null) return null;
        return new Assign(frame.name(row.result), tree.expressions.add(new Negated(value)));
    }
    if (!is<Arithmetic>(row) && !is<Compare>(row)) return null;
    const left = operand(tree, frame, program, code, row.left);
    if (left === null) return null;
    const right = operand(tree, frame, program, code, row.right);
    if (right === null) return null;
    if (is<Arithmetic>(row) && row.fails) {
        const result = checked(tree, row, left, right, placeText(program, operation.origin));
        if (result === null) return null;
        return new Assign(frame.name(row.result), result);
    }
    if (is<Arithmetic>(row) && row.operator.same(opShiftRightUnsigned)) {
        const shifted = logicalRight(tree, row, left, right);
        return new Assign(frame.name(row.result), shifted);
    }
    const operator = is<Arithmetic>(row) ? arithmetic(row) : relation(row.relation);
    if (operator === null) return null;
    return new Assign(frame.name(row.result), tree.expressions.add(new Binary(left, operator, right)));
}
