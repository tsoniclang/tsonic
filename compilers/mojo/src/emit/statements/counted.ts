import { is, type mut } from "@platform/core";
import { Block } from "../../tree/block.js";
import { Binary, Reference } from "../../tree/expression.js";
import { Intrinsic, intrinsicInt32, intrinsicRange, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { IntegerLiteral } from "../../tree/literal.js";
import { operatorAdd, operatorLess } from "../../tree/operator.js";
import { Assign, For, type Variable } from "../../tree/statement.js";
import { type ExpressionId, invoke1, invoke2 } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

// Keep the exact checked initializer and bound. The exclusive upper bound
// makes the final advance representable, even for the largest positive limit.
export function counted(frame: mut<Frame>, initial: Variable, test: ExpressionId, body: Block): boolean {
    const start = initial.value;
    if (start === null || body.count === 0) {
        return false;
    }
    const type = frame.link.tree.types.at(initial.type).name;
    if (!is<Intrinsic>(type) || (type.name !== intrinsicInt32.name && type.name !== intrinsicUInt32.name)) {
        return false;
    }
    const comparison = frame.link.tree.expressions.at(test);
    if (!is<Binary>(comparison) || comparison.operator.text !== operatorLess.text) {
        return false;
    }
    const counter = frame.link.tree.expressions.at(comparison.left);
    if (!is<Reference>(counter) || !counter.binding.same(initial.binding)) {
        return false;
    }
    const step = frame.link.tree.statement(body, body.count - 1);
    if (!is<Assign>(step)) {
        return false;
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
        return false;
    }
    const delta = frame.link.tree.expressions.at(advance.right);
    if (!is<IntegerLiteral>(delta) || delta.high !== 0 || delta.low !== 1) {
        return false;
    }
    const callee = frame.link.tree.addExpression(intrinsicRange);
    const literal = frame.link.tree.contextual(start, type.name);
    const lower = frame.link.tree.expressions.at(literal);
    const zero = is<IntegerLiteral>(lower) && lower.high === 0 && lower.low === 0;
    const view =
        zero && !frame.link.tree.form(comparison.right).literal
            ? invoke1(frame.link.tree, callee, comparison.right)
            : invoke2(frame.link.tree, callee, start, comparison.right);
    frame.statement(new For(initial.binding, view, new Block(body.first, body.count - 1)));
    return true;
}
