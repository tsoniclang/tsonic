import { taskForm } from "@core/bodies/function";
import { transferBackground, takeValue } from "../adapters/mixed.js";
import { pendingAnswer, takeAnswer } from "../adapters/subscription.js";
import { IdList } from "@base/identity/list";
import { type Slot, type SlotId } from "@core/storage/slot";
import type { Body } from "@core/bodies/body";
import { Edge, type EdgeWay, wayEnded, wayLeft } from "@core/bodies/edge";
import { Possible } from "@core/bodies/release";
import type { Projection } from "@program/targets/control/releases";
import { filled } from "@core/bodies/fillers";
import { Write } from "@core/operations/transfer";
import { following } from "../slots/access.js";
import { Specialize, Subscript } from "../../tree/expression.js";
import type { Type } from "../../tree/type.js";
import { Id } from "@base/identity/id";
import type { Constant } from "@core/storage/constant";
import { Advance, Await, type Background, Element, Entry, Produce, Scalar, type Start, Yield } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeAddress, runtimeArrived, runtimeAsks, runtimeBackground, runtimeCharacterat, runtimeCharacterwidth, type RuntimeName, runtimeReceived, runtimeStepends, runtimeStepitem,
    runtimeStepwaits, runtimeTakeitem, runtimeWaits } from "../../runtime/catalog.js";
import { intrinsicInt, intrinsicLen, intrinsicOptional, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { Binding } from "../../tree/binding.js";
import { absent } from "../../tree/literal.js";
import { operatorAdd, operatorAnd, operatorEqual, operatorIs, operatorLess } from "../../tree/operator.js";
import { Assign, Evaluate, For, If, Return, type Statement, Variable, While } from "../../tree/statement.js";
import { plainInvoke } from "../adapters/view.js";
import { slotValue } from "../values/place.js";
import { applied, runtimeCall, runtimeCall2, runtimeCall3 } from "../adapters/apply.js";
import { binary, type ExpressionId, integer, invoke1, invoke2, member, method0, method1, reference, truth, typeValue } from "../frame/expression.js";
import { behind, type Frame, heldAs, Result } from "../frame/frame.js";
import { give, taken, whole } from "../slots/operand.js";
import { infallible } from "../releases/handler.js";
import type { Source } from "../frame/source.js";
import { contentType, frameType, typeOf1, valueType } from "../types/typing.js";
import type { Variables } from "../slots/variable.js";

// The type of the result of a task, or of the items of a sequence.
export function innerType(source: Source): TypeId {
    return source.program.types.argument(source.layout.result(source.program, source.body), 0);
}

// frame.base.head, or another part of the base
export function basePart(frame: mut<Frame>, name: string): ExpressionId {
    const own = frame.fields.frame;
    if (own === null) throw new Error("A body that waits without a frame");
    const base = member(frame.link.tree, own, "base");
    return member(frame.link.tree, base, name);
}

export function headPart(frame: mut<Frame>, name: string): ExpressionId {
    const head = basePart(frame, "head");
    return member(frame.link.tree, head, name);
}

function loopOf(frame: Frame): ExpressionId {
    const loop = frame.loop;
    if (loop === null) throw new Error("A body that waits without the loop");
    return loop;
}

function named(frame: mut<Frame>, name: RuntimeName): ExpressionId {
    const binding = frame.link.runtime(name);
    return reference(frame.link.tree, binding);
}

// The step ends here. The next one goes on at this point.
function leaving(frame: mut<Frame>, discard: IdList<Statement>, result: RuntimeName): void {
    for (let i: uint32 = 0; i < discard.count(); i += 1) frame.include(discard.at(i));
    const step = named(frame, result);
    frame.statement(new Return(step));
}

function pause(frame: mut<Frame>, number: uint32, result: RuntimeName, discard: IdList<Statement>): void {
    const state = headPart(frame, "state");
    const value = integer(frame.link.tree, number);
    frame.statement(new Assign(state, value));
    leaving(frame, discard, result);
}

// frame.base.value.fill(value)
function deliver(frame: mut<Frame>, value: ExpressionId): void {
    const place = basePart(frame, "value");
    const filled = method1(frame.link.tree, place, "fill", value);
    frame.statement(new Evaluate(filled, true));
}

function positionOf(frame: Frame): ExpressionId {
    const position = frame.fields.frame;
    if (position === null) throw new Error("An await needs a coroutine frame");
    return position;
}

// The part of an operation before its point. False if the step ends there in any case.
export function ask(frame: mut<Frame>, source: Source, operation: Start | Await | Yield | Advance, number: uint32, discard: IdList<Statement>): boolean {
    if (is<Await>(operation)) {
        const task = taken(frame, source, operation.task);
        if (frame.link.names.functions.mixed && source.form.same(taskForm)) {
            const own = positionOf(frame);
            const slot = member(frame.link.tree, own, "awaited");
            const join = method1(frame.link.tree, slot, "fill", task);
            frame.statement(new Evaluate(join, true));
            return true;
        }
        const address = method0(frame.link.tree, task, "leave");
        const inner = headPart(frame, "inner");
        frame.statement(new Assign(inner, address));
        return true;
    }
    if (is<Advance>(operation)) {
        const sequence = whole(frame, source, operation.source);
        const address = method0(frame.link.tree, sequence, "leave");
        const head = basePart(frame, "head");
        const loop = loopOf(frame);
        const call = runtimeCall3(frame.link, runtimeAsks, head, address, loop);
        frame.statement(new Evaluate(call, true));
        return true;
    }
    if (is<Yield>(operation)) {
        const value = taken(frame, source, operation.value);
        deliver(frame, value);
        pause(frame, number, runtimeStepitem, discard);
    } else pause(frame, number, runtimeStepwaits, discard);
    return false;
}

// if waits(frame.base.head, 2): return stepwaits
export function wait(frame: mut<Frame>, source: Source, number: uint32, discard: IdList<Statement>, awaits: boolean): void {
    const head = basePart(frame, "head");
    const point = integer(frame.link.tree, number);
    const owner = loopOf(frame);
    const subscribed = awaits && frame.link.names.functions.mixed && source.form.same(taskForm);
    const place = positionOf(frame);
    const test = subscribed ? pendingAnswer(frame.link, owner, place) : runtimeCall2(frame.link, runtimeWaits, head, point);
    frame.enter();
    if (subscribed) pause(frame, number, runtimeStepwaits, discard);
    else leaving(frame, discard, runtimeStepwaits);
    const inside = frame.leave();
    const block = frame.link.tree.block(inside);
    frame.statement(new If(test, block, null));
}

// The closed route has run its actions. There is no delivery or error to synthesize.
export function leaveClosed(frame: mut<Frame>): void {
    let delivery = frame.delivery;
    if (delivery !== null) {
        delivery.closes = true;
        frame.delivery = delivery;
        const closed = integer(frame.link.tree, 2);
        frame.statement(new Assign(delivery.leaving, closed));
    }
    if (frame.visitor !== null && delivery === null) return frame.statement(new Return(null));
    const step = delivery !== null ? truth(frame.link.tree, false) : named(frame, runtimeStepends);
    frame.statement(new Return(step));
}

export function background(frame: mut<Frame>, source: Source, operation: Background): void {
    const task = taken(frame, source, operation.value);
    if (frame.link.names.functions.mixed) {
        const owner = loopOf(frame);
        const action = transferBackground(frame.link, owner, task);
        return frame.statement(action);
    }
    const address = method0(frame.link.tree, task, "leave");
    const loop = loopOf(frame);
    const call = runtimeCall2(frame.link, runtimeBackground, address, loop);
    frame.statement(new Evaluate(call, true));
}

// Only a proven producer gives the second type argument.
function received(frame: mut<Frame>, source: Source, task: SlotId, type: Id<Type>): ExpressionId {
    const binding = frame.link.runtime(runtimeReceived);
    let types = new IdList<Type>();
    types.append(type);
    const body = source.taskBody(task);
    if (body !== null) {
        const form = frameType(frame.link, body);
        types.append(form);
    }
    const run = frame.link.tree.types.run(types);
    const callee = frame.link.tree.expressions.add(new Specialize(binding, run));
    const head = basePart(frame, "head");
    const loop = loopOf(frame);
    return invoke2(frame.link.tree, callee, head, loop);
}

// received[String](frame.base.head, loop)
export function receive(frame: mut<Frame>, source: Source, variables: Variables, operation: Await): void {
    const task = operation.task;
    if (is<Id<Constant>>(task)) throw new Error("Expected a task with a slot");
    if (frame.link.names.functions.mixed && source.form.same(taskForm)) {
        const owner = loopOf(frame);
        const place = positionOf(frame);
        let action = new IdList<Statement>();
        const key = takeAnswer(frame.link, owner, place, action);
        const output = operation.result;
        if (output === null) return frame.includeAll(action);
        const type = source.slot(task).type;
        const value = takeValue(frame.link, type, owner, key, action);
        frame.includeAll(action);
        const row = source.slot(output);
        const held = heldAs(frame.link, row.type, row.content);
        const result = behind(frame.link.tree, value, held);
        return give(frame, source, variables, output, new Result(result, false));
    }
    const result = operation.result;
    if (result === null) {
        const inside = source.program.types.argument(source.slot(task).type, 0);
        const form = valueType(frame.link, inside);
        const call = received(frame, source, task, form);
        return frame.statement(new Evaluate(call, true));
    }
    const row = source.slot(result);
    const type = contentType(frame.link, row.type, row.content);
    const value = received(frame, source, task, type);
    const held = heldAs(frame.link, row.type, row.content);
    const place = behind(frame.link.tree, value, held);
    give(frame, source, variables, result, new Result(place, false));
}

// Progress belongs to the loop activation. The current index belongs to one round, through its finalizer.
export class Traversal implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly view: ExpressionId;

    constructor(binding: Id<Binding>, view: ExpressionId) {
        this.binding = binding;
        this.view = view;
    }
}

export class Progress implements ImplicitlyCopyable {
    readonly cursor: ExpressionId;
    readonly limit: ExpressionId;

    constructor(cursor: ExpressionId, limit: ExpressionId) {
        this.cursor = cursor;
        this.limit = limit;
    }
}

// The end of a verified Element request is a break of this loop. It can be
// implicit only if its starts require no end actions or flag changes.
function quiet(source: Source, projection: Projection, operation: OperationId, way: EdgeWay): boolean {
    const starts = source.code.starts(operation);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const id = source.code.at(starts, i);
        const site = source.code.start(id).site;
        if (!is<Edge>(site) || !site.way.same(way)) continue;
        const answer = source.code.answer(id);
        if (!is<Possible>(answer)) continue;
        if (source.code.route(answer.route).first !== null || projection.changes(id).count() !== 0) return false;
    }
    return true;
}

function storage(frame: mut<Frame>, waits: boolean, value: ExpressionId): ExpressionId {
    const type = frame.link.plain(intrinsicInt);
    if (!waits) return frame.keep(value, type);
    const zero = integer(frame.link.tree, 0);
    const home = frame.field("progress", type, zero);
    if (home === null) throw new Error("Expected storage for a loop across a wait");
    frame.statement(new Assign(home, value));
    return home;
}

export function progress(frame: mut<Frame>, source: Source, loop: OperationId, waits: boolean, projection: Projection): Progress | Traversal | null {
    const request = source.code.request(loop);
    if (request === null) return null;
    const operation = source.code.body.row(request).operation;
    if (!is<Advance>(operation)) throw new Error("Expected the published loop request");
    if (is<Produce>(operation.item)) return null;
    let view = slotValue(frame, source, operation.source);
    if (is<Entry>(operation.item)) view = member(frame.link.tree, view, "keys");
    if (is<Scalar>(operation.item)) view = method0(frame.link.tree, view, "as_bytes");
    if (!waits && is<Element>(operation.item) && !source.slot(operation.source).content.mutable()
        && source.program.copies(source.program.types.argument(source.slot(operation.source).type, 0))
        && quiet(source, projection, request, wayEnded) && quiet(source, projection, source.code.body.operation(operation.end, 0), wayLeft)) {
        const name = itemName(source, request);
        const binding = frame.link.tree.bindings.add(new Binding(name));
        const value = reference(frame.link.tree, binding);
        frame.openItem(operation.item.at, value);
        return new Traversal(binding, view);
    }
    const length = plainInvoke(frame.link, intrinsicLen, view);
    const limit = storage(frame, waits, length);
    const zero = integer(frame.link.tree, 0);
    const cursor = storage(frame, waits, zero);
    return new Progress(cursor, limit);
}

// Use the local installed from the item, including the write after an unnamed read.
function itemName(source: Source, request: OperationId): string | null {
    const read = following(source.code, request);
    if (read === null) return null;
    const body: borrow<Body> = source.code.body;
    const item = filled(body, body.row(read).operation);
    if (item === null) return null;
    const name = source.wanted(item);
    if (name !== null) return name;
    const install = following(source.code, read);
    if (install === null) return null;
    const op = body.row(install).operation;
    if (!is<Write>(op) || !is<Id<Slot>>(op.value) || !op.value.same(item)) return null;
    const slot = filled(body, op);
    return slot === null ? null : source.wanted(slot);
}

export function finishTraversal(frame: mut<Frame>, each: Traversal, body: IdList<Statement>): void {
    frame.closeItem();
    const block = frame.link.tree.block(body);
    frame.statement(new For(each.binding, each.view, block));
}

function bump(frame: mut<Frame>, cursor: ExpressionId, width: ExpressionId): void {
    const next = binary(frame.link.tree, operatorAdd, cursor, width);
    frame.statement(new Assign(cursor, next));
}

function skipHoles(frame: mut<Frame>, source: Source, operation: Advance, current: Progress): void {
    const view = slotValue(frame, source, operation.source);
    const keys = member(frame.link.tree, view, "keys");
    const key = frame.link.tree.expressions.add(new Subscript(keys, current.cursor));
    const none = frame.link.tree.expressions.add(absent);
    const hole = binary(frame.link.tree, operatorIs, key, none);
    const more = binary(frame.link.tree, operatorLess, current.cursor, current.limit);
    const skip = binary(frame.link.tree, operatorAnd, more, hole);
    frame.enter();
    const one = integer(frame.link.tree, 1);
    bump(frame, current.cursor, one);
    const inside = frame.leave();
    const block = frame.link.tree.block(inside);
    frame.statement(new While(skip, block));
}

export class Answer implements ImplicitlyCopyable {
    readonly ended: ExpressionId;
    readonly value: ExpressionId;

    constructor(ended: ExpressionId, value: ExpressionId) {
        this.ended = ended;
        this.value = value;
    }
}

export function answer(frame: mut<Frame>, source: Source, operation: Advance, current: Progress | null): Answer {
    if (current !== null) {
        if (is<Entry>(operation.item)) skipHoles(frame, source, operation, current);
        const ended = binary(frame.link.tree, operatorEqual, current.cursor, current.limit);
        return new Answer(ended, current.cursor);
    }
    const found = produced(frame, source, operation);
    const none = frame.link.tree.expressions.add(absent);
    const done = binary(frame.link.tree, operatorIs, found, none);
    return new Answer(done, found);
}

// The answer of a sequence: `rows^.next(loop)`, or `arrived(frame.base.head, loop)` behind a point.
function produced(frame: mut<Frame>, source: Source, operation: Advance): ExpressionId {
    const request = operation.item;
    if (!is<Produce>(request)) throw new Error("Expected a sequence request");
    if (request.waits) {
        const head = basePart(frame, "head");
        const loop = loopOf(frame);
        const found = runtimeCall2(frame.link, runtimeArrived, head, loop);
        return keepAnswer(frame, source, found);
    }
    const sequence = whole(frame, source, operation.source);
    const loop = loopOf(frame);
    const found = method1(frame.link.tree, sequence, "next", loop);
    return keepAnswer(frame, source, found);
}

// The producer ABI can raise even at an Advance proved infallible.
// Only the latter lacks a checked failure edge for the other live owners.
function keepAnswer(frame: mut<Frame>, source: Source, found: ExpressionId): ExpressionId {
    const address = frame.link.runtimeType(runtimeAddress);
    const type = typeOf1(frame.link, intrinsicOptional, address);
    if (source.fails(frame.current)) return frame.keep(found, type);
    const name = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(name, type, null));
    const result = reference(frame.link.tree, name);
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Assign(result, found)));
    infallible(frame, body);
    return result;
}

// The sequence and its item, if there is one.
export function item(frame: mut<Frame>, source: Source, variables: Variables, operation: Advance, found: ExpressionId): void {
    const request = operation.item;
    if (is<Scalar>(request)) {
        const view = slotValue(frame, source, operation.source);
        const read = runtimeCall2(frame.link, runtimeCharacterat, view, found);
        const type = frame.link.plain(intrinsicUInt32);
        const code = frame.keep(read, type);
        const bytes = runtimeCall(frame.link, runtimeCharacterwidth, code);
        const width = plainInvoke(frame.link, intrinsicInt, bytes);
        bump(frame, found, width);
        return give(frame, source, variables, request.value, new Result(code, true));
    }
    const index = is<Element>(request) ? request.at : is<Entry>(request) ? request.at : null;
    if (index !== null) {
        const form = is<Element>(request) ? intrinsicUInt32 : intrinsicInt;
        const at = plainInvoke(frame.link, form, found);
        give(frame, source, variables, index, new Result(at, true));
        const one = integer(frame.link.tree, 1);
        return bump(frame, found, one);
    }
    if (!is<Produce>(request)) throw new Error("Expected a sequence request");
    const kind = source.slot(operation.source).type;
    const form = valueType(frame.link, kind);
    const callee = typeValue(frame.link.tree, form);
    // Only a successful advance reaches these two projections.
    const at = method0(frame.link.tree, found, "value");
    const again = invoke1(frame.link.tree, callee, at);
    give(frame, source, variables, operation.source, new Result(again, false));
    const row = source.slot(request.value);
    const type = contentType(frame.link, row.type, row.content);
    const from = method0(frame.link.tree, found, "value");
    const value = applied(frame.link, runtimeTakeitem, type, from);
    const held = heldAs(frame.link, row.type, row.content);
    const place = behind(frame.link.tree, value, held);
    give(frame, source, variables, request.value, new Result(place, false));
}

// The body gives its result, or a sequence ends.
export function conclude(frame: mut<Frame>, source: Source, value: ExpressionId | null): void {
    if (value !== null) deliver(frame, value);
    else if (source.form.waits && !source.form.yields) {
        const nothing = frame.link.tree.expressions.add(absent);
        deliver(frame, nothing);
    }
    const step = named(frame, runtimeStepends);
    frame.statement(new Return(step));
}
