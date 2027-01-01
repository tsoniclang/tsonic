import { Scalars, Cursor, Elements } from "@core/bodies/statements";
import type { Protocol, Traversal } from "@core/bodies/statements";
import type { Point, BindingRef } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { borrow, mut, ImplicitlyCopyable, uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import {
    signalLeft,
    signalExhausted,
    nativeSignal,
    writtenSignal,
    impossibleSignal,
} from "@program/targets/control/bodies";
import { Impossible, Path, MoveValue } from "@program/targets/control/events";
import type { Outcome, ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import { kindSlice } from "@types/domains/domains";
import { applied, runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { plainInvoke, counted } from "../adapters/view.js";
import { enterCleanup, onFailure, complete, follow } from "../cleanup/entries.js";
import { passThrough } from "../cleanup/route.js";
import { writeUse, required } from "../expressions/expression.js";
import { save, settle, wholeLocal, wholePlace } from "../expressions/places.js";
import { eventAt, outcomesAt } from "../frame/events.js";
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
} from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { heldAs, exposed } from "../frame/held.js";
import { decide, failing, handled, disposition } from "../frame/signals.js";
import type { Reading } from "../frame/source.js";
import { movedOut } from "../slots/moved.js";
import { activeCase, awaitItem, freshPrefix, awaitTask } from "../suspension/resume.js";
import { frameArgument } from "../frame/arguments.js";
import { valueType } from "../types/typing.js";
import { readLoan } from "../values/arm.js";
import { loanForm } from "../../layout/loan.js";
import {
    runtimeTakeitem,
    runtimeTakeOption,
    runtimeAddress,
    runtimeKeep,
    runtimeCharacterat,
    runtimeCharacterwidth,
} from "../../runtime/catalog.js";
import { type Binding, temporary } from "../../tree/binding.js";
import { Subscript } from "../../tree/expression.js";
import { intrinsicUInt32, intrinsicOptional, intrinsicInt, intrinsicLen } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import type { Block } from "../../tree/block.js";
import { operatorGreaterEqual, operatorLess, operatorAdd, operatorIs } from "../../tree/operator.js";
import { Handler, Variable, Assign, If, Protect, Evaluate, jumpBreak } from "../../tree/statement.js";
import type { Id } from "@base/identity/id";

export class Round implements ImplicitlyCopyable {
    readonly held: boolean;
    readonly test: ExpressionId | null;
    constructor(held: boolean, test: ExpressionId | null) {
        this.held = held;
        this.test = test;
    }
}

// Opens the loop up to its item.
export function nextItem(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): Round {
    const protocol: borrow<Protocol<Use>> = loop.protocol;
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
    const start = frame.written();
    let test: ExpressionId | null = null;
    complete(reading, frame, loop.request);
    if (is<Elements>(protocol) && counter !== null) {
        const index = counter;
        const size = counted(frame.link, iterator);
        const leave = exhaustion(reading, frame, loop, null);
        test = limitTest(frame, start, index, size, leave);
        const value = frame.link.tree.addExpression(new Subscript(iterator, index));
        bindElement(reading, frame, loop, value, false);
        const one = integer(frame.link.tree, 1);
        const next = binary(frame.link.tree, operatorAdd, index, one);
        frame.statement(new Assign(index, next));
    } else if (is<Scalars>(protocol) && counter !== null) {
        const bytes = method0(frame.link.tree, iterator, "as_bytes");
        const limit = plainInvoke(frame.link, intrinsicLen, bytes);
        const offset = protocol.index === null ? counter : plainInvoke(frame.link, intrinsicInt, counter);
        const leave = exhaustion(reading, frame, loop, null);
        test = limitTest(frame, start, offset, limit, leave);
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
        const leave = exhaustion(reading, frame, loop, planned ? result : null);
        frame.statement(new If(finished, leave, null));
        const moved = planned ? take(frame.link.tree, result) : result;
        const value = planned
            ? runtimeCall(frame.link, runtimeTakeOption, moved)
            : method0(frame.link.tree, result, "take");
        deliver(reading, frame, loop, value);
    }
    return new Round(held, test);
}

// Both a native iteration variable and an indexed element name the stored representation.
function elementValue(reading: Reading, frame: mut<Frame>, binding: BindingRef, item: ExpressionId): ExpressionId {
    const target = reading.body.binding(binding);
    if (target.mode.owned() || target.mode.mutable()) {
        return item;
    }
    const form = loanForm(reading.program, target.type, false);
    return readLoan(frame, target.type, form, item);
}

// Opens the loop of Mojo up to its item, and gives the name that Mojo binds.
export function eachItem(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    direct: boolean,
): Id<Binding> {
    const name = direct ? frame.name(loop.item) : frame.link.tree.bindings.add(temporary("item", 1));
    frame.begin();
    complete(reading, frame, loop.request);
    const item = reference(frame.link.tree, name);
    bindElement(reading, frame, loop, item, direct);
    return name;
}

function bindElement(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    item: ExpressionId,
    direct: boolean,
): void {
    const type = reading.body.binding(loop.item).type;
    if (direct && wholePlace(reading, frame, loop.item, type, item)) {
        frame.useView(loop.item, false);
        frame.bind(loop.item, item);
        complete(reading, frame, loop.deliver.point);
        return;
    }
    if (!direct && wholeLocal(reading, frame, loop.item, type, item)) {
        complete(reading, frame, loop.deliver.point);
        return;
    }
    const element = elementValue(reading, frame, loop.item, item);
    if (direct) {
        frame.bind(loop.item, element);
        complete(reading, frame, loop.deliver.point);
    } else {
        deliver(reading, frame, loop, element);
    }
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

function limitTest(
    frame: mut<Frame>,
    start: uint32,
    index: ExpressionId,
    limit: ExpressionId,
    leave: Block,
): ExpressionId | null {
    // The last statement of exhaustion is always a break.
    if (!frame.body.canSuspend && frame.written() === start && leave.count === 1) {
        return binary(frame.link.tree, operatorLess, index, limit);
    }
    const finished = binary(frame.link.tree, operatorGreaterEqual, index, limit);
    frame.statement(new If(finished, leave, null));
    return null;
}

function exhaustion(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    empty: ExpressionId | null,
): Block {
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
    return frame.end();
}

// Opens the loop over a producer up to its item. The producer stands in its home again before the body runs.
export function producedItem(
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
    const leave = exhaustion(reading, frame, loop, null);
    frame.statement(new If(done, leave, null));
    const selected = method0(frame.link.tree, result, "take");
    const at = frame.temporary(selected, false);
    const make = typeValue(frame.link.tree, form);
    const owner = invoke1(frame.link.tree, make, at);
    const refill = method1(frame.link.tree, home, "fill", owner);
    frame.statement(new Evaluate(refill, true));
    const item = valueType(frame.link, reading.body.binding(loop.item).type);
    const value = applied(frame.link, runtimeTakeitem, item, at);
    deliver(reading, frame, loop, value);
}

function answer(reading: Reading, frame: mut<Frame>, point: Point, advance: ExpressionId): ExpressionId {
    const event = eventAt(reading.body, point);
    const failed: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).failed;
    const address = frame.link.runtimeType(runtimeAddress);
    const optional = frame.link.typeOf1(intrinsicOptional, address);
    const name = frame.link.tree.bindings.add(temporary("cursor", 1));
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
            frame.unreached();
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
        failing(reading, frame, event, how);
    }
    complete(reading, frame, point);
    return result;
}

function progress(reading: Reading, frame: mut<Frame>, id: BindingRef | null, text: boolean): ExpressionId {
    const zero = integer(frame.link.tree, 0);
    const start = text && id === null ? zero : plainInvoke(frame.link, intrinsicUInt32, zero);
    return id === null ? frame.temporary(start, false) : save(reading, frame, id, start);
}
