import type { Verified } from "@core/bodies/verified";
import { Arithmetic, Compare, Not } from "@core/operations/compute";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Binary, Negated } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { operand } from "../slots/operand.js";
import { arithmetic, relation } from "../values/number.js";

export function compute(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Arithmetic | Compare | Not): Assign | null {
    if (is<Not>(row)) {
        const value = operand(tree, frame, program, code, row.operand);
        if (value === null) return null;
        return new Assign(frame.name(row.result), tree.expressions.add(new Negated(value)));
    }
    const operator = is<Arithmetic>(row) ? arithmetic(row) : relation(row.relation);
    if (operator === null) return null;
    const left = operand(tree, frame, program, code, row.left);
    if (left === null) return null;
    const right = operand(tree, frame, program, code, row.right);
    if (right === null) return null;
    return new Assign(frame.name(row.result), tree.expressions.add(new Binary(left, operator, right)));
}
