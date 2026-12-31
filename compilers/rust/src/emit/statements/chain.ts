import { IdList } from "@base/identity/list";
import { Call, Literal, Read } from "@core/bodies/expressions";
import type { ExpressionKind } from "@core/bodies/expressions";
import { Evaluate, Sequence } from "@core/bodies/statements";
import type { StatementKind } from "@core/bodies/statements";
import type { StatementRef } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import {
    AsyncSequence,
    ConstructorBody,
    SequenceBody,
    Task,
    signalCompleted,
    signalFailed,
    signalLeft,
} from "@program/targets/control/bodies";
import type { Invocation } from "@program/targets/control/bodies";
import { EndValue, Ordered } from "@program/targets/control/cleanup";
import type { End, GeneralRef } from "@program/targets/control/cleanup";
import { Finish, Path, Raise, Suspension } from "@program/targets/control/events";
import type { Departure, ItemDelivery, Outcome, Use } from "@program/targets/control/events";
import { kindVoid } from "@types/domains/domains";
import { lastEnd, continues } from "../cleanup/route.js";
import { rawCall } from "../expressions/expression.js";
import { location } from "../expressions/places.js";
import { eventAt, outcomesAt, written } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Expression } from "../../tree/expression.js";
import { UnitChain } from "../../tree/statement.js";

// Compare the effective entry within the selected scope. Empty links can
// separate the call site from the shared ordered end.
function terminalEnd(page: Source, node: Sequence, exit: Departure): boolean {
    if (!is<Finish>(exit.arrival) || rowCount(exit.continuation) !== 0) {
        return false;
    }
    return lastEnd(page, node.scope, exit.entry, false);
}

export function inlineInput(frame: Frame, page: Source, use: Use): boolean {
    const conversion = use.convert;
    if (
        use.save !== null ||
        (conversion !== null && !continues(frame, page, eventAt(page.body, conversion))) ||
        !continues(frame, page, eventAt(page.body, use.observe)) ||
        !continues(frame, page, eventAt(page.body, use.handoff))
    ) {
        return false;
    }
    const leaf: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    return is<Read | Literal>(leaf);
}

function unitCall(frame: Frame, page: Source, node: Sequence, id: StatementRef): boolean {
    const statement: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (!is<Evaluate<Use>>(statement) || statement.value.save !== null) {
        return false;
    }
    const source = page.body.expression(statement.value.expression);
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
    if (
        !is<Call<Use, Invocation>>(call) ||
        !call.target.fails ||
        !page.program.types.kind(source.type).same(kindVoid)
    ) {
        return false;
    }
    if (
        !continues(frame, page, eventAt(page.body, call.handoff)) ||
        !continues(frame, page, eventAt(page.body, statement.value.observe)) ||
        !continues(frame, page, eventAt(page.body, statement.value.handoff))
    ) {
        return false;
    }
    const callee: borrow<Use | null> = call.callee;
    const receiver: borrow<Use | null> = call.receiver;
    if (
        (callee !== null && !inlineInput(frame, page, callee)) ||
        (receiver !== null && !inlineInput(frame, page, receiver))
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        if (!inlineInput(frame, page, rowAt(call.inputs, i))) {
            return false;
        }
    }
    const invokeAt = eventAt(page.body, call.invoke);
    if (!invokeAt.reachable || !continues(frame, page, invokeAt)) {
        return false;
    }
    const failed: borrow<Outcome | null> = outcomesAt(page.body, invokeAt, frame.context).failed;
    return is<Path>(failed) && is<Raise>(failed.transfer.pending.reason) && terminalEnd(page, node, failed.transfer);
}

export function chainStart(frame: Frame, page: Source, node: Sequence): uint32 {
    let first = rowCount(node.children);
    if (
        !page.body.signature.fails ||
        is<ConstructorBody | Task | SequenceBody | AsyncSequence>(page.body.form) ||
        !page.program.types.kind(page.body.signature.result.type).same(kindVoid)
    ) {
        return first;
    }
    const event = eventAt(page.body, node.fallthrough);
    if (!event.reachable || !continues(frame, page, event)) {
        return first;
    }
    const left: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).left;
    if (!is<Path>(left) || left.transfer.pending.payload !== null || !terminalEnd(page, node, left.transfer)) {
        return first;
    }
    while (first > 0 && unitCall(frame, page, node, rowAt(node.children, first - 1))) {
        first -= 1;
    }
    return first;
}

export function writeChain(frame: mut<Frame>, page: Source, node: Sequence, first: uint32): void {
    let calls = new IdList<Expression>();
    for (let i = first; i < rowCount(node.children); i += 1) {
        const id = rowAt(node.children, i);
        const statement: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
        if (!is<Evaluate<Use>>(statement)) {
            throw new Error("Missing unit statement");
        }
        const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(
            statement.value.expression,
        ).kind;
        if (!is<Call<Use, Invocation>>(call)) {
            throw new Error("Missing unit call");
        }
        const result = rawCall(frame, page, call, false);
        if (result === null) {
            throw new Error("Missing unit invocation");
        }
        calls.append(result);
        const invoke = eventAt(page.body, call.invoke);
        const answers = outcomesAt(page.body, invoke, frame.context);
        written(frame, page, invoke, signalCompleted, answers.completed);
        written(frame, page, invoke, signalFailed, answers.failed);
    }
    const region = rowAt(page.cleanup.regions, node.scope.position);
    if (region === null) {
        throw new Error("Missing release region");
    }
    const order: borrow<Ordered | GeneralRef> = region.form;
    if (!is<Ordered>(order)) {
        throw new Error("Missing ordered end");
    }
    const end: borrow<End> = rowAt(order.ends, rowCount(order.ends) - 1).work;
    if (!is<EndValue>(end)) {
        throw new Error("Missing common release");
    }
    const owner = location(frame, page, end.value);
    const run = frame.tree.expressions.run(calls);
    const name = frame.fresh();
    frame.statement(new UnitChain(name, run, owner, page.layout.releaseExecutor(end.type) !== null));
    const last = eventAt(page.body, node.fallthrough);
    const answers = outcomesAt(page.body, last, frame.context);
    written(frame, page, last, signalLeft, answers.left);
}
