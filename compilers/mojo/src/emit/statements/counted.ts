import { Compare, Literal, Read, type ExpressionKind } from "@core/bodies/expressions";
import { Declare, type Loop, type StatementKind } from "@core/bodies/statements";
import { BindingRef } from "@core/bodies/structure";
import { type borrow, is, type mut } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Order } from "../../selection/order.js";
import { Block } from "../../tree/block.js";
import { Binary, Reference } from "../../tree/expression.js";
import { Intrinsic, intrinsicInt32, intrinsicRange, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { IntegerLiteral } from "../../tree/literal.js";
import { operatorAdd, operatorLess } from "../../tree/operator.js";
import { Assign, For, type Variable } from "../../tree/statement.js";
import { type ExpressionId, invoke2 } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

// Re-evaluating the bound must amount to reading the same scalar.
function stable(reading: Reading, order: Order, test: Use): boolean {
    const comparison: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
        test.expression,
    ).kind;
    if (!is<Compare<Use>>(comparison)) {
        return false;
    }
    const bound: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
        comparison.right.expression,
    ).kind;
    if (is<Literal>(bound)) {
        return true;
    }
    if (!is<Read>(bound) || !is<BindingRef>(bound.root)) {
        return false;
    }
    const binding = reading.body.binding(bound.root);
    return (
        !binding.mode.mutable() &&
        !binding.storage.addressRequired &&
        !binding.storage.sharedCell &&
        order.writes.at(bound.root.position) === 0
    );
}

function isolated(reading: Reading, frame: Frame, node: Loop<Use>): boolean {
    const start = node.initial;
    const test: borrow<Use | null> = node.test;
    const order: borrow<Order | null> = frame.order;
    if (start === null || test === null || order === null) {
        return false;
    }
    const local: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(start).kind;
    if (!is<Declare<Use>>(local) || order.writes.at(local.binding.position) !== 1) {
        return false;
    }
    const binding = reading.body.binding(local.binding);
    return (
        binding.mode.owned() &&
        !binding.storage.captured &&
        !binding.storage.addressRequired &&
        stable(reading, order, test)
    );
}

// Keep the exact checked initializer and bound. The exclusive upper bound
// makes the final advance representable, even for the largest positive limit.
export function counted(
    reading: Reading,
    frame: mut<Frame>,
    node: Loop<Use>,
    initial: Variable,
    test: ExpressionId,
    body: Block,
): boolean {
    const start = initial.value;
    if (start === null || body.count === 0 || !isolated(reading, frame, node)) {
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
    const view = invoke2(frame.link.tree, callee, start, comparison.right);
    frame.statement(new For(initial.binding, view, new Block(body.first, body.count - 1)));
    return true;
}
