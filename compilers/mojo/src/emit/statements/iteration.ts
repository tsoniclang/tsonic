import { decide, handled, disposition } from "../frame/signals.js";
import {
    signalLeft,
    signalExhausted,
    signalFailed,
    nativeSignal,
    writtenSignal,
    impossibleSignal,
} from "@program/targets/control/bodies";
import { enterCleanup } from "../cleanup/entries.js";
import {
    Impossible,
    Path,
    type Outcome,
    MoveValue,
    type ItemDelivery,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import type { Point, BindingRef } from "@core/bodies/structure";
import { Producer, Scalars, type Protocol, Cursor, Elements, type Traversal } from "@core/bodies/statements";
import { Error, type borrow, is, type mut } from "@platform/core";
import { rowAt } from "@platform/list";
import { activeCase, awaitItem, freshPrefix, awaitTask } from "../suspension/resume.js";
import { kindList, kindSlice } from "@types/domains/domains";
import { heldAs, exposed, type Frame } from "../frame/frame.js";
import { intrinsicUInt32, intrinsicOptional, intrinsicInt, intrinsicLen } from "../../tree/intrinsic.js";
import {
    runtimeTakeitem,
    runtimeTakeOption,
    runtimeAddress,
    runtimeKeep,
    runtimeUnreached,
    runtimeCharacterat,
    runtimeCharacterwidth,
} from "../../runtime/catalog.js";
import { Handler, Variable, Assign, For, If, While, Protect, Evaluate, jumpBreak } from "../../tree/statement.js";
import { Binding } from "../../tree/binding.js";
import {
    method1,
    invoke0,
    invoke1,
    typeValue,
    reference,
    binary,
    integer,
    method0,
    take,
    type ExpressionId,
} from "../frame/expression.js";
import { applied, runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { plainInvoke, counted } from "../adapters/view.js";
import { frameArgument, valueType } from "../types/typing.js";
import { onFailure, passThrough, complete, follow } from "./exits.js";
import type { Reading } from "../frame/source.js";
import { Subscript } from "../../tree/expression.js";
import { absent } from "../../tree/literal.js";
import { operatorGreaterEqual, operatorAdd, operatorIs } from "../../tree/operator.js";
import { writeUse, required } from "../expressions/expression.js";
import { loanForm } from "../../layout/loan.js";
import { lentValue } from "../values/arm.js";
import { save, settle } from "../expressions/places.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { movedOut } from "../slots/moved.js";
import { writeStatement } from "./statement.js";

export function request(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    if (is<Producer>(protocol)) {
        return producer(reading, frame, loop, source);
    }
    const sourceType = reading.body.expression(loop.source.expression).type;
    const itemType = reading.body.binding(loop.item).type;
    const iterable =
        !reading.program.types.kind(sourceType).same(kindList) ||
        reading.program.implicit(itemType) ||
        frame.link.layout.bits.has(itemType);
    const nativeFor =
        iterable &&
        is<Elements>(protocol) &&
        loop.deliver.sourceUnchanged &&
        loop.waiting === null &&
        protocol.index === null;
    const protectedLoop = loop.close !== null;
    if (protectedLoop) {
        frame.begin();
    }
    if (nativeFor) {
        each(reading, frame, loop, source);
        exhaust(reading, frame, loop);
    } else {
        // The cursor was installed at source.save. The advance call names
        // that binding and performs its own receiver observation.
        const type = reading.body.expression(loop.source.expression).type;
        const loan = !loop.source.mode.owned() && !reading.program.types.kind(type).same(kindSlice);
        const saved = loop.source.save;
        const iterator =
            saved !== null ? frame.local(saved) : is<Cursor<Use>>(protocol) ? source : frame.temporary(source, loan);
        let counter: ExpressionId | null = null;
        let held = is<Cursor<Use>>(protocol) && saved !== null && rowAt(frame.storage, saved.position).field !== null;
        if (is<Elements>(protocol) || is<Scalars>(protocol)) {
            const index = is<Scalars>(protocol) ? protocol.index : is<Elements>(protocol) ? protocol.index : null;
            held = index !== null && rowAt(frame.storage, index.position).field !== null;
            counter = progress(reading, frame, index, is<Scalars>(protocol));
        }
        if (held) {
            freshPrefix(frame);
        }
        frame.begin();
        complete(reading, frame, loop.request);
        if (is<Elements>(protocol) && counter !== null) {
            const index = counter;
            const size = counted(frame.link, iterator);
            const finished = binary(frame.link.tree, operatorGreaterEqual, index, size);
            stop(reading, frame, loop, finished, null);
            const value = frame.link.tree.addExpression(new Subscript(iterator, index));
            deliver(reading, frame, loop, value);
            const one = integer(frame.link.tree, 1);
            const next = binary(frame.link.tree, operatorAdd, index, one);
            frame.statement(new Assign(index, next));
        } else if (is<Scalars>(protocol) && counter !== null) {
            const bytes = method0(frame.link.tree, iterator, "as_bytes");
            const limit = plainInvoke(frame.link, intrinsicLen, bytes);
            const offset = protocol.index === null ? counter : plainInvoke(frame.link, intrinsicInt, counter);
            const finished = binary(frame.link.tree, operatorGreaterEqual, offset, limit);
            stop(reading, frame, loop, finished, null);
            const scalar = runtimeCall2(frame.link, runtimeCharacterat, iterator, offset);
            const code = frame.temporary(scalar, false);
            const size = runtimeCall(frame.link, runtimeCharacterwidth, code);
            const width = protocol.index === null ? plainInvoke(frame.link, intrinsicInt, size) : size;
            const next = binary(frame.link.tree, operatorAdd, counter, width);
            frame.statement(new Assign(counter, next));
            deliver(reading, frame, loop, code);
        } else {
            const advance = is<Cursor<Use>>(protocol)
                ? required(reading, frame, protocol.advance)
                : method0(frame.link.tree, iterator, "next");
            const waiting: borrow<Suspension | null> = loop.waiting;
            const next = waiting === null ? advance : awaitTask(reading, frame, waiting, advance);
            if (next === null) {
                throw new Error("An iterator delivers a step");
            }
            const result = frame.temporary(next, false);
            const none = frame.link.tree.addExpression(absent);
            const finished = binary(frame.link.tree, operatorIs, result, none);
            if (is<Cursor<Use>>(protocol)) {
                decide(reading, frame, protocol.advance.decision);
            }
            const item = reading.body.binding(loop.item).type;
            const planned = frame.link.layout.releasing.requiresPlan(item);
            stop(reading, frame, loop, finished, planned ? result : null);
            const moved = planned ? take(frame.link.tree, result) : result;
            const value = planned
                ? runtimeCall(frame.link, runtimeTakeOption, moved)
                : method0(frame.link.tree, result, "take");
            deliver(reading, frame, loop, value);
        }
        if (held && rowAt(frame.storage, loop.item.position).field !== null) {
            freshPrefix(frame);
        }
        writeStatement(reading, frame, loop.body);
        complete(reading, frame, loop.onContinue);
        const body = frame.end();
        frame.statement(new While(null, body));
    }
    if (protectedLoop) {
        const code = frame.end();
        frame.begin();
        close(reading, frame, loop);
        const cleanup = frame.end();
        frame.statement(new Protect(code, null, cleanup));
    }
}

// The items of a list that nothing changes, in the loop of Mojo.
function each(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    const itemType = reading.body.binding(loop.item).type;
    const home = rowAt(frame.storage, loop.item.position);
    const direct = home.field === null && !home.guarded;
    const name = direct ? frame.name(loop.item) : frame.link.tree.bindings.add(new Binding(null));
    frame.begin();
    complete(reading, frame, loop.request);
    const item = reference(frame.link.tree, name);
    const mode = reading.body.binding(loop.item).mode;
    const form = loanForm(reading.program, itemType, false);
    const element = mode.owned() || mode.mutable() ? item : lentValue(frame.link, itemType, form, item);
    if (direct) {
        frame.bind(loop.item, element);
        complete(reading, frame, loop.deliver.point);
    } else {
        deliver(reading, frame, loop, element);
    }
    writeStatement(reading, frame, loop.body);
    complete(reading, frame, loop.onContinue);
    const body = frame.end();
    const binder = direct && frame.aliasesUsed.at(loop.item.position) === 0 ? null : name;
    frame.statement(new For(binder, source, body));
}

export function deliver(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    item: ExpressionId,
): void {
    const access = loop.deliver.access;
    const type = reading.body.binding(loop.item).type;
    const fromPlace = is<Elements>(loop.protocol) && is<MoveValue>(access);
    let value = fromPlace ? movedOut(frame.link, type, item) : item;
    if (is<Cursor<Use>>(loop.protocol)) {
        const mode = reading.body.binding(loop.item).mode;
        const held = heldAs(frame.link, type, mode);
        value = exposed(frame.link, value, held);
    }
    settle(reading, frame, loop.item, value);
    complete(reading, frame, loop.deliver.point);
}

export function exhaust(reading: Reading, frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const request = eventAt(reading.body, loop.request);
    const exhausted: borrow<Outcome | null> = request.at(frame.contextAt(request)).exhausted;
    if (exhausted !== null) {
        follow(reading, frame, exhausted);
        handled(reading, frame, request, signalExhausted, disposition(exhausted));
    }
    const event = eventAt(reading.body, loop.exhausted);
    const edges = outcomesAt(event, frame.contextAt(event));
    const exit: borrow<Outcome | null> = edges.left;
    if (exit !== null) {
        if (is<Path>(exit)) {
            enterCleanup(reading, frame, exit.transfer, null, null);
        }
        handled(reading, frame, event, signalLeft, disposition(exit));
    } else {
        complete(reading, frame, loop.exhausted);
    }
}

export function close(reading: Reading, frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const closing: borrow<Use | null> = loop.close;
    if (closing !== null) {
        const result = writeUse(reading, frame, closing);
        if (result !== null) {
            frame.statement(new Evaluate(result, true));
        }
        complete(reading, frame, closing.handoff);
    }
}

function stop(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    test: ExpressionId,
    empty: ExpressionId | null,
): void {
    frame.begin();
    if (empty !== null) {
        const owner = take(frame.link.tree, empty);
        const end = method0(frame.link.tree, owner, "deinit_assert_empty");
        frame.statement(new Evaluate(end, true));
    }
    exhaust(reading, frame, loop);
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    if (is<Cursor<Use>>(protocol) && protocol.advance.decision !== null) {
        complete(reading, frame, protocol.advance.decision);
    }
    frame.statement(jumpBreak);
    const leave = frame.end();
    frame.statement(new If(test, leave, null));
}

function producer(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    const type = reading.body.expression(loop.source.expression).type;
    const form = valueType(frame.link, type);
    const waiting: borrow<Suspension | null> = loop.waiting;
    let home = source;
    const saved = loop.source.save;
    if (saved !== null) {
        home = frame.home(saved);
    } else if (waiting !== null) {
        const selected = activeCase(frame, waiting).outstanding;
        if (selected === null) {
            throw new Error("Missing suspended sequence home");
        }
        home = frame.home(selected);
    } else {
        const keep = frame.link.runtime(runtimeKeep);
        const storage = frame.link.typeOf1(keep, form);
        const make = typeValue(frame.link.tree, storage);
        const empty = invoke0(frame.link.tree, make);
        home = frame.temporary(empty, false);
    }
    if (saved === null) {
        const fill = method1(frame.link.tree, home, "fill", source);
        frame.statement(new Evaluate(fill, true));
    }
    complete(reading, frame, loop.source.handoff);
    if (waiting !== null) {
        freshPrefix(frame);
    }
    frame.begin();
    const sequence = method0(frame.link.tree, home, "take");
    let next = sequence;
    if (waiting !== null) {
        next = awaitItem(reading, frame, waiting, sequence);
    } else {
        const loan = frame.link.layout.releaseLooped(type);
        const input = frameArgument(frame.link, frame.loop, loan);
        next = method1(frame.link.tree, sequence, "next", input);
    }
    const result = answer(reading, frame, loop.request, next);
    if (waiting !== null) {
        complete(reading, frame, waiting.resume);
    }
    const none = frame.link.tree.addExpression(absent);
    const done = binary(frame.link.tree, operatorIs, result, none);
    stop(reading, frame, loop, done, null);
    const selected = method0(frame.link.tree, result, "take");
    const at = frame.temporary(selected, false);
    const make = typeValue(frame.link.tree, form);
    const owner = invoke1(frame.link.tree, make, at);
    const refill = method1(frame.link.tree, home, "fill", owner);
    frame.statement(new Evaluate(refill, true));
    const item = valueType(frame.link, reading.body.binding(loop.item).type);
    const value = applied(frame.link, runtimeTakeitem, item, at);
    deliver(reading, frame, loop, value);
    writeStatement(reading, frame, loop.body);
    complete(reading, frame, loop.onContinue);
    const body = frame.end();
    frame.statement(new While(null, body));
}

function answer(reading: Reading, frame: mut<Frame>, point: Point, advance: ExpressionId): ExpressionId {
    const event = eventAt(reading.body, point);
    const failed: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).failed;
    const address = frame.link.runtimeType(runtimeAddress);
    const optional = frame.link.typeOf1(intrinsicOptional, address);
    const name = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(name, optional, null));
    const result = reference(frame.link.tree, name);
    if (failed !== null && is<Path>(failed) && passThrough(reading, frame, failed.transfer)) {
        frame.statement(new Assign(result, advance));
    } else {
        frame.begin();
        frame.statement(new Assign(result, advance));
        const call = frame.end();
        if (failed !== null && is<Path>(failed)) {
            const handler = onFailure(reading, frame, failed.transfer, null);
            frame.statement(new Protect(call, handler, null));
        } else {
            frame.begin();
            const binding = frame.link.runtime(runtimeUnreached);
            const unreachable = reference(frame.link.tree, binding);
            const fault = invoke0(frame.link.tree, unreachable);
            frame.statement(new Evaluate(fault, true));
            const handler = frame.end();
            frame.statement(new Protect(call, new Handler(null, handler), null));
        }
    }
    if (failed !== null) {
        const how = is<Impossible>(failed)
            ? impossibleSignal
            : is<Path>(failed) && !passThrough(reading, frame, failed.transfer)
              ? writtenSignal
              : nativeSignal;
        handled(reading, frame, event, signalFailed, how);
    }
    complete(reading, frame, point);
    return result;
}

function progress(reading: Reading, frame: mut<Frame>, id: BindingRef | null, text: boolean): ExpressionId {
    const zero = integer(frame.link.tree, 0);
    const start = text && id === null ? zero : plainInvoke(frame.link, intrinsicUInt32, zero);
    return id === null ? frame.temporary(start, false) : save(reading, frame, id, start);
}
