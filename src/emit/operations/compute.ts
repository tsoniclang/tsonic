import type { BodyRows } from "@core/bodies/body";
import { Arithmetic, Compare, Not } from "@core/operations/compute";
import type { Operation } from "@core/operations/operation";
import type { Program } from "@program/rows/program";
import { opAdd, opSubtract, opMultiply, opBitAnd, opBitOr, opBitXor } from "@syntax/tokens/operators";
import { relationEqual, relationNotEqual, relationLess, relationLessEqual, relationGreater, relationGreaterEqual } from "@types/domains/operators";
import { plainType } from "../../layout/shape.js";
import { Binary, Negated } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { operand } from "../slots/operand.js";

function comparison(row: Compare): string | null {
    const relation = row.relation;
    if (relation.same(relationEqual)) return "==";
    if (relation.same(relationNotEqual)) return "!=";
    if (relation.same(relationLess)) return "<";
    if (relation.same(relationLessEqual)) return "<=";
    if (relation.same(relationGreater)) return ">";
    if (relation.same(relationGreaterEqual)) return ">=";
    return null;
}

function arithmetic(row: Arithmetic): string | null {
    if (row.fails) return null;
    const op = row.operator;
    if (op.same(opAdd)) return "+";
    if (op.same(opSubtract)) return "-";
    if (op.same(opMultiply)) return "*";
    if (op.same(opBitAnd)) return "&";
    if (op.same(opBitOr)) return "|";
    if (op.same(opBitXor)) return "^";
    return null;
}

export function compute(program: Program, rows: BodyRows, row: Operation): Assign | null {
    if (is<Not>(row)) {
        const value = operand(program, rows, row.operand);
        if (value === null) return null;
        return new Assign(row.result.position, new Negated(move(value)));
    }
    if (is<Compare>(row)) {
        const op = comparison(row);
        const left = operand(program, rows, row.left);
        const right = operand(program, rows, row.right);
        if (op === null || left === null || right === null) return null;
        return new Assign(row.result.position, new Binary(move(left), op, move(right), null));
    }
    if (!is<Arithmetic>(row)) return null;
    const op = arithmetic(row);
    const left = operand(program, rows, row.left);
    const right = operand(program, rows, row.right);
    const type = plainType(program.types.kind(rows.slots.at(row.result).type));
    if (op === null || left === null || right === null || type === null) return null;
    return new Assign(row.result.position, new Binary(move(left), op, move(right), type));
}
