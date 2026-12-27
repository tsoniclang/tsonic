import type { Shapes } from "../../layout/size.js";
import type { Body } from "@core/bodies/body";
import { find } from "./map.js";
import { Find, Arithmetic, Compare, Not, Unary, Convert } from "@core/operations/compute";
import type { Operation } from "@core/operations/operation";
import { comparePosition, compareText, compareIdentity, PlainSubject, relationEqual, relationNotEqual, relationLess, relationLessEqual, relationGreater, relationGreaterEqual } from "@types/domains/operators";
import { binaryNumber, unaryNumber, conversion } from "../values/number.js";
import { Binary, Negated } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { operand } from "../slots/operand.js";

function comparison(row: Compare): string | null {
    const relation = row.relation;
    const subject = row.subject;
    if (is<PlainSubject>(subject) && subject.same(compareIdentity)) return relation.same(relationEqual) ? "same" : "different";
    if (relation.same(relationEqual)) return "==";
    if (relation.same(relationNotEqual)) return "!=";
    if (relation.same(relationLess)) return "<";
    if (relation.same(relationLessEqual)) return "<=";
    if (relation.same(relationGreater)) return ">";
    if (relation.same(relationGreaterEqual)) return ">=";
    return null;
}

export function compute(shapes: Shapes, rows: Body, row: Operation): Assign | null {
    if (is<Find>(row)) return find(shapes, rows, row);
    if (is<Not>(row)) {
        const value = operand(shapes, rows, row.operand);
        if (value === null) return null;
        return new Assign(row.result.position, new Negated(move(value)));
    }
    if (is<Compare>(row)) {
        const op = comparison(row);
        const left = operand(shapes, rows, row.left);
        const right = operand(shapes, rows, row.right);
        if (op === null || left === null || right === null) return null;
        let comparisonValue = new Binary(move(left), op, move(right), null);
        const subject = row.subject;
        comparisonValue.position = is<PlainSubject>(subject) && subject.same(comparePosition);
        comparisonValue.text = is<PlainSubject>(subject) && subject.same(compareText);
        return new Assign(row.result.position, move(comparisonValue));
    }
    if (is<Arithmetic>(row)) return binaryNumber(shapes, rows, row);
    if (is<Unary>(row)) return unaryNumber(shapes, rows, row);
    if (is<Convert>(row)) return conversion(shapes, rows, row);
    return null;
}
