import { concat } from "../../platform/format.js";
import { rowCount } from "@platform/list";
import { is, type mut } from "@platform/core";
import { Block } from "../../tree/block.js";
import { Binary, Reference } from "../../tree/expression.js";
import { Intrinsic, intrinsicRange } from "../../tree/intrinsic.js";
import { IntegerLiteral } from "../../tree/literal.js";
import { operatorAdd, operatorSubtract } from "../../tree/operator.js";
import { Assign, For, While, type Variable } from "../../tree/statement.js";
import { type ExpressionId, invoke1, invoke2 } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

// Shared has proved the counter, its bounds and the step of one for every integer type. The upper bound is not reached,
// so the last advance is representable even at the largest value. A start of zero needs no mention, unless the end is
// a literal too and nothing else would give the type.
export function counted(frame: mut<Frame>, initial: Variable, test: ExpressionId): ExpressionId | null {
    const start = initial.value;
    const comparison = frame.link.tree.expressions.at(test);
    const type = frame.link.tree.types.at(initial.type).name;
    if (start === null || !is<Binary>(comparison) || !is<Intrinsic>(type)) {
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

// The last row is the native loop itself, before any exit dispatch or cleanup.
export function loopLabel(frame: mut<Frame>, label: string | null): void {
    if (label !== null) {
        const loop = frame.writtenId(frame.written() - 1);
        frame.link.tree.remarks.add(loop, false, concat(label, ":"));
    }
}
