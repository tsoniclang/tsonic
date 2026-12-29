import type { OperationId } from "@core/operations/operation";
import type { Verified } from "@core/bodies/verified";
import { Arithmetic, Compare, Convert, Not, Unary } from "@core/operations/compute";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Slot } from "@core/storage/slot";
import type { Operand, Place } from "@core/storage/place";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import {
    compareIdentity,
    compareText,
    PlainSubject,
    positions,
    relationEqual,
    relationLess,
    relationLessEqual,
    relationGreater,
    relationGreaterEqual,
    type Relation,
} from "@types/domains/operators";
import { Load, Address, Builtin, TextValue, type Expression, Binary, Negated } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { operand } from "../slots/operand.js";
import { placeText } from "../frame/link.js";
import { opShiftRightUnsigned } from "@syntax/tokens/operators";
import { logicalRight, arithmetic, checked, convert, relation, single } from "../values/number.js";

export function compute(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    id: OperationId,
): Assign | null {
    const operation = code.body.row(id);
    const row = operation.operation;
    if (is<Unary>(row) || is<Convert>(row)) {
        const value = operand(tree, frame, program, code, is<Unary>(row) ? row.operand : row.operand);
        if (value === null) {
            return null;
        }
        const place = placeText(program, operation.origin);
        const expression = is<Unary>(row) ? single(tree, row, value, place) : convert(tree, row, value, place);
        if (expression === null) {
            return null;
        }
        return new Assign(frame.name(is<Unary>(row) ? row.result : row.result), expression);
    }
    if (is<Not>(row)) {
        const value = operand(tree, frame, program, code, row.operand);
        if (value === null) {
            return null;
        }
        return new Assign(frame.name(row.result), tree.expressions.add(new Negated(value)));
    }
    if (!is<Arithmetic>(row) && !is<Compare>(row)) {
        return null;
    }
    const left = operand(tree, frame, program, code, is<Arithmetic>(row) ? row.left : row.left);
    if (left === null) {
        return null;
    }
    const right = operand(tree, frame, program, code, is<Arithmetic>(row) ? row.right : row.right);
    if (right === null) {
        return null;
    }
    if (is<Compare>(row)) {
        const subject = row.subject;
        if (is<PlainSubject>(subject) && subject.same(compareIdentity)) {
            let inputs = new IdList<Expression>();
            const lhs = row.left;
            const layout = is<Id<Place>>(lhs) ? program.classLayout(code.body.place(lhs).type) : null;
            const native = layout !== null && layout.form.external !== null;
            inputs.append(native ? reference(tree, left) : left);
            inputs.append(native ? reference(tree, right) : right);
            const run = tree.expressions.run(inputs);
            const equal = tree.expressions.add(
                new Builtin(native ? "core::cmp::PartialEq::eq" : "core::ptr::eq", run, false),
            );
            const value = row.relation.same(relationEqual) ? equal : tree.expressions.add(new Negated(equal));
            return new Assign(frame.name(row.result), value);
        }
        if (is<PlainSubject>(subject) && subject.same(compareText)) {
            const op = relation(row.relation);
            if (op === null) {
                return null;
            }
            const a = textRead(tree, frame, code, row.left, left);
            const b = textRead(tree, frame, code, row.right, right);
            return new Assign(frame.name(row.result), tree.expressions.add(new Binary(a, op, b)));
        }
        if (positions(subject)) {
            const site = placeText(program, operation.origin);
            return new Assign(frame.name(row.result), ordered(tree, row.relation, left, right, site));
        }
    }
    if (is<Arithmetic>(row) && row.fails) {
        const result = checked(tree, row, left, right, placeText(program, operation.origin));
        if (result === null) {
            return null;
        }
        return new Assign(frame.name(row.result), result);
    }
    if (is<Arithmetic>(row) && row.operator.same(opShiftRightUnsigned)) {
        const shifted = logicalRight(tree, row, left, right);
        return new Assign(frame.name(row.result), shifted);
    }
    const operator = is<Arithmetic>(row) ? arithmetic(row) : relation(row.relation);
    if (operator === null) {
        return null;
    }
    return new Assign(
        frame.name(is<Arithmetic>(row) ? row.result : row.result),
        tree.expressions.add(new Binary(left, operator, right)),
    );
}

function textRead(
    tree: mut<Tree>,
    frame: Frame,
    code: Verified,
    source: Operand,
    value: Id<Expression>,
): Id<Expression> {
    if (is<Id<Place>>(source)) {
        const root = code.body.place(source).root;
        if (is<Id<Slot>>(root) && frame.uses.original(root.position)) {
            return reference(tree, value);
        }
    }
    return tree.expressions.add(new Address(value, false, true));
}

function positionFunction(order: Relation): string {
    if (order.same(relationLess)) {
        return "tsonic_runtime::position::less";
    }
    if (order.same(relationLessEqual)) {
        return "tsonic_runtime::position::less_equal";
    }
    if (order.same(relationGreater)) {
        return "tsonic_runtime::position::greater";
    }
    if (order.same(relationGreaterEqual)) {
        return "tsonic_runtime::position::greater_equal";
    }
    return order.same(relationEqual) ? "tsonic_runtime::position::equal" : "tsonic_runtime::position::different";
}

function ordered(
    tree: mut<Tree>,
    order: Relation,
    left: Id<Expression>,
    right: Id<Expression>,
    site: string,
): Id<Expression> {
    let args = new IdList<Expression>();
    args.append(tree.expressions.add(new Address(left, false, true)));
    args.append(tree.expressions.add(new Address(right, false, true)));
    args.append(tree.expressions.add(new TextValue(site, false)));
    const run = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(positionFunction(order), run, true));
}

function reference(tree: mut<Tree>, pointer: Id<Expression>): Id<Expression> {
    const value = tree.expressions.add(new Load(pointer, false));
    return tree.expressions.add(new Address(value, false, true));
}
