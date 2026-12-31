import { rowCount } from "@platform/list";
import { is, type mut } from "@platform/core";
import { Block } from "../../tree/block.js";
import { Binary, Reference } from "../../tree/expression.js";
import { Intrinsic, intrinsicInt32, intrinsicRange, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { IntegerLiteral } from "../../tree/literal.js";
import { operatorAdd, operatorLess, operatorSubtract } from "../../tree/operator.js";
import { Assign, For, While, type Variable } from "../../tree/statement.js";
import { type ExpressionId, invoke1, invoke2 } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

// Keep the exact checked initializer and bound. The exclusive upper bound
// makes the final advance representable, even for the largest positive limit.
export function counted(frame: mut<Frame>, initial: Variable, test: ExpressionId, body: Block): ExpressionId | null {
    const start = initial.value;
    if (start === null || body.count === 0) {
        return null;
    }
    const type = frame.link.tree.types.at(initial.type).name;
    if (!is<Intrinsic>(type) || (type.name !== intrinsicInt32.name && type.name !== intrinsicUInt32.name)) {
        return null;
    }
    const comparison = frame.link.tree.expressions.at(test);
    if (!is<Binary>(comparison) || comparison.operator.text !== operatorLess.text) {
        return null;
    }
    const counter = frame.link.tree.expressions.at(comparison.left);
    if (!is<Reference>(counter) || !counter.binding.same(initial.binding)) {
        return null;
    }
    const step = frame.link.tree.statement(body, body.count - 1);
    if (!is<Assign>(step)) {
        return null;
    }
    const target = frame.link.tree.expressions.at(step.target);
    const advance = frame.link.tree.expressions.at(step.value);
    if (
        !is<Reference>(target) ||
        !target.binding.same(initial.binding) ||
        !is<Binary>(advance) ||
        !advance.left.same(step.target) ||
        advance.operator.text !== operatorAdd.text
    ) {
        return null;
    }
    const delta = frame.link.tree.expressions.at(advance.right);
    if (!is<IntegerLiteral>(delta) || delta.high !== 0 || delta.low !== 1) {
        return null;
    }
    const callee = frame.link.tree.addExpression(intrinsicRange);
    const literal = frame.link.tree.contextual(start, type.name);
    const lower = frame.link.tree.expressions.at(literal);
    const zero = is<IntegerLiteral>(lower) && lower.high === 0 && lower.low === 0;
    return zero && !frame.link.tree.form(comparison.right).literal
        ? invoke1(frame.link.tree, callee, comparison.right)
        : invoke2(frame.link.tree, callee, start, comparison.right);
}

// Repeat only a native scalar step. A call could throw into a different handler at a continue.
export function localAdvance(frame: Frame, next: Block): Assign | null {
    if (next.count !== 1 || rowCount(frame.link.names.records.order(frame.body).finalizers) !== 0) {
        return null;
    }
    const step = frame.link.tree.statement(next, 0);
    if (!is<Assign>(step) || !is<Reference>(frame.link.tree.expressions.at(step.target))) {
        return null;
    }
    const value = frame.link.tree.expressions.at(step.value);
    if (
        !is<Binary>(value) ||
        !value.left.same(step.target) ||
        !(value.operator.same(operatorAdd) || value.operator.same(operatorSubtract))
    ) {
        return null;
    }
    return is<IntegerLiteral>(frame.link.tree.expressions.at(value.right)) ? step : null;
}

export function writeCounter(
    frame: mut<Frame>,
    initial: Variable | null,
    test: ExpressionId | null,
    range: ExpressionId | null,
    body: Block,
): void {
    if (range !== null && initial !== null) {
        frame.statement(new For(initial.binding, range, body));
        return;
    }
    if (initial !== null) {
        frame.statement(initial);
    }
    frame.statement(new While(test, body));
}
