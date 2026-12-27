import { IdList } from "@base/identity/list";
import type { SlotId } from "@core/storage/slot";
import { Specialize } from "../../tree/expression.js";
import type { Type } from "../../tree/type.js";
import { Id } from "@base/identity/id";
import type { Constant } from "@core/storage/constant";
import { Advance, Await, type Background, Produce, type Start, Yield } from "@core/operations/control";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeAddress, runtimeArrived, runtimeAsks, runtimeBackground, type RuntimeName, runtimeReceived, runtimeStepends, runtimeStepitem,
    runtimeStepwaits, runtimeTakeitem, runtimeWaits } from "../../runtime/catalog.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { Assign, Evaluate, If, Return } from "../../tree/statement.js";
import { applied, runtimeCall2, runtimeCall3 } from "../adapters/apply.js";
import { type ExpressionId, integer, invoke1, invoke2, member, method0, method1, reference, typeValue } from "../frame/expression.js";
import { behind, type Frame, heldAs, Result } from "../frame/frame.js";
import { give, taken, whole } from "../slots/operand.js";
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
    const self = reference(frame.link.tree, own);
    const base = member(frame.link.tree, self, "base");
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
function pause(frame: mut<Frame>, number: uint32, result: RuntimeName): void {
    const state = headPart(frame, "state");
    const value = integer(frame.link.tree, number);
    frame.statement(new Assign(state, value));
    const step = named(frame, result);
    frame.statement(new Return(step));
}

// frame.base.value.fill(value)
function deliver(frame: mut<Frame>, value: ExpressionId): void {
    const place = basePart(frame, "value");
    const filled = method1(frame.link.tree, place, "fill", value);
    frame.statement(new Evaluate(filled, true));
}

// The part of an operation before its point. False if the step ends there in any case.
export function ask(frame: mut<Frame>, source: Source, operation: Start | Await | Yield | Advance, number: uint32): boolean {
    if (is<Await>(operation)) {
        const task = taken(frame, source, operation.task);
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
        pause(frame, number, runtimeStepitem);
    } else pause(frame, number, runtimeStepwaits);
    return false;
}

// if waits(frame.base.head, 2): return stepwaits
export function wait(frame: mut<Frame>, number: uint32): void {
    const head = basePart(frame, "head");
    const point = integer(frame.link.tree, number);
    const test = runtimeCall2(frame.link, runtimeWaits, head, point);
    frame.enter();
    const step = named(frame, runtimeStepwaits);
    frame.statement(new Return(step));
    const inside = frame.leave();
    const block = frame.link.tree.block(inside);
    frame.statement(new If(test, block, null));
}

// The closed route has run its actions. There is no delivery or error to synthesize.
export function leaveClosed(frame: mut<Frame>): void {
    const step = named(frame, runtimeStepends);
    frame.statement(new Return(step));
}

export function background(frame: mut<Frame>, source: Source, operation: Background): void {
    const task = taken(frame, source, operation.value);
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

// The answer of a sequence: `rows^.next(loop)`, or `arrived(frame.base.head, loop)` behind a point.
export function answer(frame: mut<Frame>, source: Source, operation: Advance): ExpressionId {
    const address = frame.link.runtimeType(runtimeAddress);
    const type = typeOf1(frame.link, intrinsicOptional, address);
    const request = operation.item;
    if (!is<Produce>(request)) throw new Error("Expected a sequence request");
    if (request.waits) {
        const head = basePart(frame, "head");
        const loop = loopOf(frame);
        const found = runtimeCall2(frame.link, runtimeArrived, head, loop);
        return frame.keep(found, type);
    }
    const sequence = whole(frame, source, operation.source);
    const loop = loopOf(frame);
    const found = method1(frame.link.tree, sequence, "next", loop);
    return frame.keep(found, type);
}

// The sequence and its item, if there is one.
export function item(frame: mut<Frame>, source: Source, variables: Variables, operation: Advance, found: ExpressionId): void {
    const request = operation.item;
    if (!is<Produce>(request)) throw new Error("Expected a sequence delivery");
    const kind = source.slot(operation.source).type;
    const form = valueType(frame.link, kind);
    const callee = typeValue(frame.link.tree, form);
    // Only a successful advance reaches these two projections.
    const at = method0(frame.link.tree, found, "unsafe_value");
    const again = invoke1(frame.link.tree, callee, at);
    give(frame, source, variables, operation.source, new Result(again, false));
    const row = source.slot(request.value);
    const type = contentType(frame.link, row.type, row.content);
    const from = method0(frame.link.tree, found, "unsafe_value");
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
