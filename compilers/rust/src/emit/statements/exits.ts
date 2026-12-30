import { separate } from "../expressions/separate.js";
import { Type } from "../../tree/type.js";
import { smallLiteral } from "../../tree/literal.js";
import { Builtin, Dispatch, Excluded, type Expression, Indirect, Invoke, PendingPart } from "../../tree/expression.js";
import {
    CatchError,
    Finish as Complete,
    Evaluate as EvaluateValue,
    Hold,
    Match,
    MatchArm,
    Pause,
    Resume,
    Return,
    UnitChain,
    exitLoop,
    nextIteration,
} from "../../tree/statement.js";
import {
    AsyncSequence,
    ConstructorBody,
    type Invocation,
    SequenceBody,
    type Signal,
    Task,
    impossibleSignal,
    nativeSignal,
    signalCompleted,
    signalFailed,
    signalLeft,
    writtenSignal,
} from "@program/targets/control/bodies";
import { eventAt, outcomesAt, returningReceiver, written } from "../frame/events.js";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import { kindVoid } from "@types/domains/domains";
import {
    BreakLoop,
    CloseBody,
    ContinueLoop,
    Evaluate,
    ReturnValue,
    Sequence,
    type StatementKind,
    ThrowValue,
} from "@core/bodies/statements";
import { Point, type ScopeRef, type StatementRef, samePoint } from "@core/bodies/structure";
import { Call, type ExpressionKind, Literal, Read } from "@core/bodies/expressions";
import {
    type Arrival,
    BreakTo,
    CatchAt,
    Closing,
    ContinueAt,
    ContinueHere,
    type Departure,
    type EntryKey,
    type Event,
    FinalizeAt,
    Finish,
    Impossible,
    type ItemDelivery,
    Normal,
    type Outcome,
    Path,
    type Pending,
    Raise,
    ReturnResult,
    Suspension,
    type Use,
} from "@program/targets/control/events";
import { Arrive, type End, EndValue, type GeneralRef, Ordered, OrderedStart } from "@program/targets/control/cleanup";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { IdList } from "@base/identity/list";
import { rawCall } from "../expressions/calls.js";
import { bindValue, location } from "../expressions/places.js";
import { appendRow, rowAt, rowCount } from "@platform/list";
import { type ExpressionId, FinalizerRoute, type Frame } from "../frame/frame.js";
import { type CleanupInput, RangeCall, enterCleanup, entryBlock } from "../cleanup/entries.js";
import type { Source } from "../frame/source.js";
import { assembleReceiver } from "../expressions/construction.js";

export function directFinish(page: Source, exit: Departure): boolean {
    return is<Finish>(exit.arrival) && rowCount(exit.continuation) === 0 && unchanged(page, exit);
}

export function unchanged(page: Source, exit: Departure): boolean {
    return is<Arrive>(page.cleanup.first(exit.entry));
}

export function depart(
    frame: mut<Frame>,
    page: Source,
    exit: Departure,
    result: ExpressionId | null,
    input: CleanupInput,
): void {
    const payload = exit.pending.payload;
    let saved = result;
    const form = page.body.form;
    if (saved === null && is<ConstructorBody>(form) && is<ReturnResult>(exit.pending.reason)) {
        const receiver = frame.name(form.receiver);
        saved = frame.tree.receiverUse(receiver, true, false);
    }
    const direct = directFinish(page, exit);
    if (
        !direct &&
        payload !== null &&
        saved !== null &&
        !is<Raise>(exit.pending.reason) &&
        !returningReceiver(page.body, exit.pending)
    ) {
        bindValue(frame, page, payload, saved, false);
        saved = null;
    } else if (!direct && payload === null && saved !== null && !is<ConstructorBody>(form)) {
        // A result without a value has no home. Its call still runs before the ends and the finalizers.
        frame.discard(saved);
        saved = null;
    }
    enterCleanup(frame, page, exit, input);
    finishInterval(frame, page, exit, saved);
}

export function arrive(
    frame: mut<Frame>,
    page: Source,
    arrival: Arrival,
    pending: Pending,
    result: ExpressionId | null,
): void {
    const reason = pending.reason;
    if (is<CatchAt>(arrival)) {
        const error = arrival.error;
        const target = frame.handler(arrival.handler.position, error);
        frame.catches(arrival.handler.position);
        frame.statement(new CatchError(target));
        return;
    }
    if (is<FinalizeAt>(arrival)) {
        throw new Error("Missing Rust finalizer continuation");
    }
    if (is<BreakTo>(reason)) {
        frame.statement(exitLoop(reason.loop.position));
        return;
    }
    if (is<ContinueAt>(reason)) {
        frame.statement(nextIteration(reason.loop.position));
        return;
    }
    if (is<Point>(arrival)) {
        return;
    }
    const payload = pending.payload;
    const error = is<Raise>(reason) || (is<Closing>(reason) && payload !== null);
    const value = error ? null : result !== null || payload === null ? result : frame.local(payload);
    const form = page.body.form;
    if (is<SequenceBody | AsyncSequence | Task>(form)) {
        frame.statement(new Complete(value, error, is<Closing>(reason)));
        return;
    }
    if (is<ReturnResult | Raise | Closing>(reason) || is<Finish>(arrival)) {
        frame.statement(new Return(value, !error && page.body.signature.fails, error));
    }
}

export function finishInterval(frame: mut<Frame>, page: Source, exit: Departure, result: ExpressionId | null): void {
    if (is<FinalizeAt>(exit.arrival)) {
        continueAt(frame, page, exit, exit.arrival, 0);
    } else {
        arrive(frame, page, exit.arrival, exit.pending, result);
    }
}

function continueAt(frame: mut<Frame>, page: Source, exit: Departure, arrival: Arrival, next: uint32): void {
    if (!is<FinalizeAt>(arrival)) {
        arrive(frame, page, arrival, exit.pending, null);
        return;
    }
    const label = arrival.body.position;
    const source = exit.pending.payload;
    const reason = exit.pending.reason;
    const failed = is<Raise>(reason) || (is<Closing>(reason) && source !== null);
    const payload =
        is<ReturnResult>(reason) && source !== null && !returningReceiver(page.body, exit.pending)
            ? frame.name(source)
            : null;
    for (let i = frame.firstRoute; i < rowCount(frame.routes); i += 1) {
        const earlier = rowAt(frame.routes, i);
        if (earlier.entry.body.position === label && earlier.entry.context === arrival.context) {
            frame.statement(new Pause(label, i, failed, payload));
            return;
        }
    }
    frame.begin();
    if (next < rowCount(exit.continuation) && everCompletes(page, arrival.body)) {
        continueAt(frame, page, exit, rowAt(exit.continuation, next), next + 1);
    }
    const continuation = frame.end();
    const index = rowCount(frame.routes);
    const resume = new Resume(index, continuation, failed, payload);
    const last = next + 1 === rowCount(exit.continuation) ? rowAt(exit.continuation, next) : null;
    const after = is<Normal>(exit.pending.reason) && is<Point>(last) ? last : null;
    appendRow(frame.routes, new FinalizerRoute(arrival, resume, after, is<Raise>(reason) && is<Finish>(last)));
    frame.statement(new Pause(label, index, failed, payload));
}

// The function result can be unit even when distinct owners reach the same
// finalizer. Group only the native return carries registered for this label.
export function payloadCount(frame: mut<Frame>, page: Source, finalizer: StatementRef, first: uint32): uint32 {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(finalizer).kind;
    if (!is<Sequence>(node)) {
        throw new Error("Expected a finalizer sequence");
    }
    const enter = eventAt(page.body, node.enter);
    let kinds = new PairIndex();
    const start = frame.tree.pendingVariants.count();
    for (let i: uint32 = first; i < rowCount(frame.routes); i += 1) {
        const route = rowAt(frame.routes, i);
        const name = route.resume.payload;
        if (route.entry.body.position !== finalizer.position || name === null) {
            continue;
        }
        const waiting = enter.at(route.entry.context);
        const pending = rowAt(waiting.context.waiting, 0).pending;
        const source = pending.payload;
        if (source === null) {
            throw new Error("Expected a pending return value");
        }
        const mode: uint32 = pending.mode.mutable() ? 2 : pending.mode.read() ? 1 : 0;
        const next = kinds.count();
        const key = kinds.insert(page.body.binding(source).type.position, mode, next);
        frame.tree.pendingVariants.insert(finalizer.position, name.position, key === null ? next : key);
    }
    if (kinds.count() === 1) {
        while (frame.tree.pendingVariants.count() > start) {
            frame.tree.pendingVariants.pop();
        }
    }
    return kinds.count();
}

// Compare the effective entry within the selected scope. Empty links can
// separate the call site from the shared ordered end.
function terminalEnd(page: Source, node: Sequence, exit: Departure): boolean {
    if (!is<Finish>(exit.arrival) || rowCount(exit.continuation) !== 0) {
        return false;
    }
    return lastEnd(page, node.scope, exit.entry, false);
}

export function lastEnd(page: Source, scope: ScopeRef, first: EntryKey, closing: boolean): boolean {
    const key = page.cleanup.first(first);
    if (is<Arrive>(key)) {
        return false;
    }
    const entry = rowAt(page.cleanup.entries, key.position);
    if (rowCount(entry.changes) !== 0 || rowCount(entry.sample) !== 0 || entry.install !== null) {
        return false;
    }
    const start = entry.start;
    const next = entry.success;
    const selectedScope = entry.scope;
    if (
        !is<OrderedStart>(start) ||
        !is<Arrive>(next) ||
        selectedScope === null ||
        selectedScope.position !== scope.position ||
        selectedScope.owner.serial !== scope.owner.serial
    ) {
        return false;
    }
    const region = rowAt(page.cleanup.regions, scope.position);
    if (region === null) {
        return false;
    }
    const order: borrow<Ordered | GeneralRef> = region.form;
    if (!is<Ordered>(order) || start.index + 1 !== rowCount(order.ends)) {
        return false;
    }
    const action = rowAt(order.ends, start.index);
    const failed: borrow<Departure | null> = entry.onFailure;
    return (
        action.fails &&
        action.condition === null &&
        rowCount(action.before) === 0 &&
        is<EndValue>(action.work) &&
        failed !== null &&
        (closing
            ? is<Closing>(failed.pending.reason) && failed.pending.payload !== null
            : is<Raise>(failed.pending.reason)) &&
        directFinish(page, failed)
    );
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

export function proceed(frame: mut<Frame>, page: Source, at: Point): void {
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return;
    }
    separate(frame, page, event, null);
    const answers = outcomesAt(page.body, event, frame.context);
    if (answers.completesReceiver) {
        assembleReceiver(frame, page, answers.conditionalReceiver);
    }
    const outcome: borrow<Outcome | null> = answers.completed;
    written(frame, page, event, signalCompleted, outcome);
    if (is<Path>(outcome)) {
        depart(frame, page, outcome.transfer, null, null);
    }
}

export function continues(frame: Frame, page: Source, event: Event): boolean {
    if (!event.reachable) {
        return true;
    }
    const outcome: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).completed;
    return !is<Path>(outcome) || (is<Point>(outcome.transfer.arrival) && unchanged(page, outcome.transfer));
}

// Whether the native call hands a failure to its caller as a result.
function returnsFailure(native: Expression): boolean {
    if (is<Builtin>(native)) {
        return native.propagate;
    }
    if (is<Invoke>(native)) {
        return native.fails;
    }
    if (is<Dispatch>(native)) {
        return native.fails ?? false;
    }
    return is<Indirect>(native) && (native.fails ?? false);
}

function returnsCall(frame: Frame, page: Source, id: StatementRef, value: ExpressionId): boolean {
    const native = frame.tree.expressionAt(value);
    if (!returnsFailure(native)) {
        return false;
    }
    if (!page.body.signature.fails || is<SequenceBody | AsyncSequence | Task>(page.body.form)) {
        return false;
    }
    const statement: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (!is<ReturnValue<Use>>(statement)) {
        return false;
    }
    const input: borrow<Use | null> = statement.value;
    if (input === null || input.save !== null) {
        return false;
    }
    const source = page.body.expression(input.expression);
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
    if (!is<Call<Use, Invocation>>(call) || !call.target.fails || !source.type.same(page.body.signature.result.type)) {
        return false;
    }
    const event = eventAt(page.body, call.invoke);
    const failed: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).failed;
    return is<Path>(failed) && is<Raise>(failed.transfer.pending.reason) && directFinish(page, failed.transfer);
}

export function leave(frame: mut<Frame>, page: Source, id: StatementRef, value: ExpressionId | null): void {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    let install: Point | null = null;
    let at: Point;
    if (is<ReturnValue<Use>>(node)) {
        install = node.install;
        at = node.leave;
    } else if (is<ThrowValue<Use>>(node)) {
        at = node.leave;
    } else if (is<BreakLoop>(node)) {
        at = node.leave;
    } else if (is<ContinueLoop>(node)) {
        at = node.leave;
    } else if (is<CloseBody>(node)) {
        at = node.leave;
    } else {
        throw new Error("Missing Rust departure");
    }
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        if (value !== null) {
            frame.discard(value);
        }
        return;
    }
    const answers = outcomesAt(page.body, event, frame.context);
    const exit: borrow<Outcome | null> = answers.left;
    if (!is<Path>(exit)) {
        written(frame, page, event, signalLeft, exit);
        if (value !== null) {
            frame.discard(value);
        }
        return;
    }
    if (install !== null && continues(frame, page, eventAt(page.body, install))) {
        proceed(frame, page, install);
    } else if (install !== null) {
        const payload = exit.transfer.pending.payload;
        if (value !== null && payload !== null && !returningReceiver(page.body, exit.transfer.pending)) {
            bindValue(frame, page, payload, value, false);
            proceed(frame, page, install);
            if (splitSignal(frame, page, event, signalLeft, null)) {
                return;
            }
            written(frame, page, event, signalLeft, exit);
            enterCleanup(frame, page, exit.transfer, null);
            finishInterval(frame, page, exit.transfer, null);
            return;
        }
        proceed(frame, page, install);
    }
    if (splitSignal(frame, page, event, signalLeft, value)) {
        return;
    }
    written(frame, page, event, signalLeft, exit);
    if (value !== null && directFinish(page, exit.transfer) && returnsCall(frame, page, id, value)) {
        let result = new Return(value, false, false);
        result.direct = true;
        frame.statement(result);
        return;
    }
    depart(frame, page, exit.transfer, value, null);
}

export function splitSignal(
    frame: mut<Frame>,
    page: Source,
    event: Event,
    signal: Signal,
    input: CleanupInput | Suspension | ExpressionId,
): boolean {
    const active = frame.context;
    if (active === null || !frame.insideFinalizer) {
        return false;
    }
    const groups = page.cleanup.nativeGroups(event);
    if (rowCount(groups) < 2) {
        return false;
    }
    frame.usesPending = true;
    let returned: ExpressionId | null = null;
    if (is<Id<Expression>>(input)) {
        const name = frame.fresh();
        frame.statement(new Hold(name, input));
        returned = frame.tree.read(name);
    }
    let arms = new IdList<MatchArm>();
    const limit = rowCount(frame.routes);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        let keys = new IdList<Expression>();
        let entered: uint32 | null = null;
        for (let j: uint32 = 0; j < rowCount(group.indices); j += 1) {
            const row = event.at(rowAt(group.indices, j));
            const entry = rowAt(row.context.waiting, 0).entry;
            for (let k: uint32 = 0; k < limit; k += 1) {
                const route = rowAt(frame.routes, k);
                if (route.entry.body.position === active.body.position && route.entry.context === entry) {
                    const number = route.resume.number;
                    const key = smallLiteral(new Type("u32", null, null, null), number);
                    keys.append(frame.expression(key));
                    if (entered === null || rowAt(group.indices, j) === group.representative) {
                        entered = k;
                    }
                }
            }
        }
        if (entered === null) {
            continue;
        }
        const selected = event.at(group.representative);
        frame.context = rowAt(frame.routes, entered).entry;
        frame.begin();
        if (signal.replacing()) {
            const replacement = selected.replacement;
            if (replacement === null || is<Suspension | Id<Expression>>(input)) {
                throw new Error("Missing waiting replacement");
            }
            if (is<RangeCall>(input) && is<Arrive>(page.cleanup.first(replacement))) {
                frame.statement(new EvaluateValue(input.value));
                frame.emission.handle(event, group, signal, nativeSignal);
            } else {
                entryBlock(frame, page, replacement, input);
                frame.emission.handle(event, group, signal, writtenSignal);
            }
        } else {
            const outcome: borrow<Outcome | null> = signal.outcome(selected);
            if (outcome === null) {
                throw new Error("Missing waiting outcome");
            }
            if (is<Path>(outcome)) {
                if (is<Suspension>(input)) {
                    const index = samePoint(event.point, input.point)
                        ? group.representative
                        : eventAt(page.body, input.point).index(selected.context);
                    let found = false;
                    for (let j: uint32 = 0; j < rowCount(input.cases); j += 1) {
                        const resume = rowAt(input.cases, j);
                        if (resume.context === index) {
                            depart(frame, page, outcome.transfer, null, resume.outstanding);
                            found = true;
                            break;
                        }
                    }
                    if (!found) {
                        throw new Error("Missing waiting resumption");
                    }
                } else if (is<Id<Expression>>(input)) {
                    depart(frame, page, outcome.transfer, returned, null);
                } else {
                    depart(frame, page, outcome.transfer, null, input);
                }
            } else if (is<Impossible>(outcome)) {
                const excluded = frame.expression(new Excluded());
                frame.statement(new EvaluateValue(excluded));
            }
            frame.emission.handle(
                event,
                group,
                signal,
                is<Impossible>(outcome) ? impossibleSignal : is<Path>(outcome) ? writtenSignal : nativeSignal,
            );
        }
        const body = frame.end();
        frame.context = active;
        const patterns = frame.tree.expressions.run(keys);
        arms.append(frame.tree.arms.add(new MatchArm(patterns, body)));
    }
    frame.begin();
    const impossible = frame.expression(new Excluded());
    frame.statement(new EvaluateValue(impossible));
    const miss = frame.end();
    const tag = frame.expression(new PendingPart(active.body.position, null));
    const choices = frame.tree.arms.run(arms);
    frame.statement(new Match(tag, choices, miss));
    return true;
}

// A finalizer that always leaves on its own way has no continuation in any context.
function everCompletes(page: Source, id: StatementRef): boolean {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    return !is<Sequence>(node) || eventAt(page.body, node.fallthrough).reachable;
}

export function completes(frame: Frame, page: Source, id: StatementRef): boolean {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (!is<Sequence>(node)) {
        return true;
    }
    if (!everCompletes(page, id)) {
        return false;
    }
    const event = eventAt(page.body, node.fallthrough);
    if (event.resumesWaiting) {
        return true;
    }
    const normal: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).completed;
    return is<ContinueHere>(normal) || (is<Path>(normal) && is<Point>(normal.transfer.arrival));
}

export function excludesMiss(frame: Frame, page: Source, at: Point | null): boolean {
    if (at === null) {
        return false;
    }
    const event = eventAt(page.body, at);
    return event.reachable && is<Impossible>(outcomesAt(page.body, event, frame.context).no);
}
