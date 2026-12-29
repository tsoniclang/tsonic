import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureBuild } from "@core/operations/build";
import { type Call, type ValueTarget } from "@core/operations/call";
import { CallableConstant, type Constant, type ConstantId } from "@core/storage/constant";
import type { ClosureId, ClosureKey, InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeKnown, runtimeNewobject, runtimeObjectof } from "../../runtime/catalog.js";
import { Choice, type Expression, Reference, Subscript } from "../../tree/expression.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicInt, intrinsicLen, intrinsicPointer } from "../../tree/intrinsic.js";
import { operatorEqual, operatorSubtract } from "../../tree/operator.js";
import { Assign, Evaluate, Inferred, Protect, type Statement, Variable } from "../../tree/statement.js";
import { plainInvoke } from "../adapters/view.js";
import { applied, runtimeCall } from "../adapters/apply.js";
import { plainFunction, valueOf } from "../types/receiver.js";
import { objectName, captureCount, nameOnly, captureName, captureSlot, environmentType } from "../types/environment.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke1,
    member,
    method0,
    method1,
    method2,
    named,
    reference,
    take,
    truth,
    typeValue,
} from "../frame/expression.js";
import { type Frame, Result } from "../frame/frame.js";
import { movedOut } from "../slots/moved.js";
import { Argument, finish, give, passed, stored, taken } from "../slots/operand.js";
import { giveFrame } from "../frame/placement.js";
import type { Source } from "../frame/source.js";
import { fixedSlot } from "../types/fixed.js";
import { slotValue } from "../values/place.js";
import { contentType, storeType, valueType } from "../types/typing.js";
import type { Variables } from "../slots/variable.js";

// add_captures(count=lend(count), name=name^)
function captured(frame: mut<Frame>, source: Source, operation: ClosureBuild): ExpressionId {
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.captures.count; position += 1) {
        const value = source.code.body.capture(source.code.body.at(operation.captures, position)).value;
        const slot = captureSlot(source.program, operation.body, position);
        let given = stored(frame, source, value, slot.type, slot.content);
        if (slot.content.owned() && frame.link.layout.environments.once(operation.body)) {
            const inner = contentType(frame.link, slot.type, slot.content);
            const type = storeType(frame.link, inner, true);
            const make = typeValue(frame.link.tree, type);
            const space = frame.link.tree.bindings.add(new Binding("captured"));
            const empty = invoke0(frame.link.tree, make);
            frame.statement(new Variable(space, type, empty));
            const here = reference(frame.link.tree, space);
            const fill = method1(frame.link.tree, here, "fill", given);
            frame.statement(new Evaluate(fill, true));
            given = take(frame.link.tree, here);
        }
        inputs.append(named(frame.link.tree, captureName(position), given));
    }
    const type = environmentType(frame.link, operation.body);
    const callee = typeValue(frame.link.tree, type);
    return invoke(frame.link.tree, callee, inputs);
}

// Only the empty storage belongs at entry. Evaluate the captures here, on each visit.
function inlineEnvironment(frame: mut<Frame>, id: ClosureId, value: ExpressionId): ExpressionId {
    const type = environmentType(frame.link, id);
    const outside = storeType(frame.link, type, true);
    let inside = outside;
    if (frame.suspends()) {
        frame.link.inside = true;
        const field = environmentType(frame.link, id);
        inside = storeType(frame.link, field, true);
        frame.link.inside = false;
    }
    const callee = typeValue(frame.link.tree, outside);
    const empty = invoke0(frame.link.tree, callee);
    const space = frame.enclosing("environment", inside, empty);
    const filled = method1(frame.link.tree, space, "fill", value);
    frame.statement(new Evaluate(filled, true));
    frame.requireEnclosing(space);
    return method0(frame.link.tree, space, "at");
}

function deviceClosure(frame: mut<Frame>, source: Source, operation: ClosureBuild): ExpressionId {
    if (operation.captures.count === 0) {
        return truth(frame.link.tree, false);
    }
    const type = fixedSlot(frame.link, operation.result);
    if (type === null) {
        throw new Error("A device closure without a fixed function");
    }
    let inputs = new IdList<Expression>();
    for (let i: uint32 = 0; i < operation.captures.count; i += 1) {
        const value = source.code.body.capture(source.code.body.at(operation.captures, i)).value;
        inputs.append(taken(frame, source, value));
    }
    const callee = typeValue(frame.link.tree, type);
    return invoke(frame.link.tree, callee, inputs);
}

// Function_a1b2c3d4(1, objectof(environment)) with the environment in the frame, or Function_a1b2c3d4(1, newobject(add_captures(…))).
export function closure(frame: mut<Frame>, source: Source, variables: Variables, operation: ClosureBuild): void {
    if (frame.link.gpu.device !== null) {
        const value = deviceClosure(frame, source, operation);
        return give(frame, source, variables, operation.result, new Result(value, false));
    }
    const type = source.slot(operation.result).type;
    const number = frame.link.names.callables.closure(operation.body);
    if (operation.captures.count === 0) {
        const value = plainFunction(frame.link, type, number);
        return give(frame, source, variables, operation.result, new Result(value, true));
    }
    const environment = captured(frame, source, operation);
    const own = source.layout.environments.block(operation.body);
    const place = own ? environment : inlineEnvironment(frame, operation.body, environment);
    if (variables.directEnvironment(operation.result)) {
        const pointer = frame.link.tree.expressions.add(intrinsicPointer);
        const to = named(frame.link.tree, "to", place);
        const address = invoke1(frame.link.tree, pointer, to);
        return frame.settle(operation.result, address);
    }
    const object = runtimeCall(frame.link, own ? runtimeNewobject : runtimeObjectof, place);
    const value = valueOf(frame.link, type, number, object, null);
    give(frame, source, variables, operation.result, new Result(value, false));
}

// The loop of the thread as the first input of a call that needs it.
export function giveLoop(frame: Frame, inputs: mut<IdList<Expression>>, looped: boolean): void {
    if (!looped) {
        return;
    }
    const loop = frame.loop;
    if (loop === null) {
        throw new Error("A function without the loop calls one that needs it");
    }
    inputs.append(loop);
}

// Shared part 6 takes an owner into a prepared slot before evaluating
// arguments. The call reads it. Its checked ends still own the remainder.
function prepared(frame: mut<Frame>, source: Source, target: ValueTarget): ExpressionId {
    const value = target.callee;
    if (is<Id<Constant>>(value)) {
        return taken(frame, source, value);
    }
    return slotValue(frame, source, value);
}

// The function behind a value that the compiler has followed. Its environment and the loop are its first inputs.
function knownFunction(
    frame: mut<Frame>,
    source: Source,
    variables: Variables,
    target: ValueTarget,
    inputs: mut<IdList<Expression>>,
): ExpressionId | null {
    const body = target.known;
    if (!is<Id<InstanceKey>>(body) && !is<Id<ClosureKey>>(body)) {
        return null;
    }
    const callee = target.callee;
    const typed = is<Id<Slot>>(callee) && variables.directEnvironment(callee);
    const value = typed || nameOnly(source, target) ? null : prepared(frame, source, target);
    const selected = frame.link.gpu.selected(source.program, source.body, frame.current);
    if (is<Id<InstanceKey>>(body)) {
        giveLoop(frame, inputs, source.layout.looped(source.layout.bodies.instance(body)));
        const binding = selected === null ? frame.link.instance(body) : frame.link.host(selected);
        return reference(frame.link.tree, binding);
    }
    if (typed && is<Id<Slot>>(callee)) {
        inputs.append(frame.variable(callee));
    } else if (value !== null && captureCount(source.program, body) !== 0) {
        const type = environmentType(frame.link, body);
        const object = member(frame.link.tree, value, objectName);
        inputs.append(applied(frame.link, runtimeKnown, type, object));
    }
    giveLoop(frame, inputs, source.layout.looped(source.layout.bodies.closure(body)));
    const binding = selected === null ? frame.link.closure(body) : frame.link.host(selected);
    return reference(frame.link.tree, binding);
}

// §14.1. Both checks have already run. The pop retains the space used by the append.
// Restore before the enclosing handler or any later operand can observe the list.
function splitCall(
    frame: mut<Frame>,
    method: ExpressionId,
    inputs: mut<IdList<Expression>>,
    element: TypeId,
    result: TypeId | null,
): ExpressionId | null {
    const front = inputs.count() - 2;
    const left = frame.link.tree.expressions.at(inputs.at(front));
    const right = frame.link.tree.expressions.at(inputs.at(front + 1));
    if (!is<Subscript>(left) || !is<Subscript>(right)) {
        throw new Error("Expected two temporary list elements");
    }
    const list = left.value;
    const index = frame.link.plain(intrinsicInt);
    const first = frame.keep(left.index, index);
    const second = frame.keep(right.index, index);
    const length = plainInvoke(frame.link, intrinsicLen, list);
    const one = integer(frame.link.tree, 1);
    const end = binary(frame.link.tree, operatorSubtract, length, one);
    const last = frame.keep(end, index);
    const exchange = method2(frame.link.tree, list, "swap_elements", second, last);
    frame.statement(new Evaluate(exchange, true));
    const item = frame.link.tree.bindings.add(new Binding(null));
    const popped = method0(frame.link.tree, list, "pop");
    frame.statement(new Inferred(item, popped, false));
    const saved = reference(frame.link.tree, item);
    const moved = binary(frame.link.tree, operatorEqual, first, last);
    const current = frame.link.tree.expressions.add(new Choice(moved, second, first));
    const place = frame.link.tree.expressions.add(new Subscript(list, current));
    inputs.replace(front, place);
    inputs.replace(front + 1, saved);
    const call = invoke(frame.link.tree, method, inputs);
    let inside = new IdList<Statement>();
    let answer: ExpressionId | null = null;
    if (result === null) {
        inside.append(frame.link.tree.addStatement(new Evaluate(call, true)));
    } else {
        const binding = frame.link.tree.bindings.add(new Binding(null));
        const type = valueType(frame.link, result);
        frame.statement(new Variable(binding, type, null));
        answer = reference(frame.link.tree, binding);
        inside.append(frame.link.tree.addStatement(new Assign(answer, call)));
    }
    const restore = movedOut(frame.link, element, saved);
    const append = method1(frame.link.tree, list, "append", restore);
    let cleanup = new IdList<Statement>();
    cleanup.append(frame.link.tree.addStatement(new Evaluate(append, true)));
    cleanup.append(frame.link.tree.addStatement(new Evaluate(exchange, true)));
    const action = frame.link.tree.block(inside);
    const after = frame.link.tree.block(cleanup);
    frame.statement(new Protect(action, null, after));
    return answer;
}

// f.call(loop, a, b), or a direct call if it is known which function the value is
export function valueCall(
    frame: mut<Frame>,
    source: Source,
    variables: Variables,
    operation: Call,
    target: ValueTarget,
): void {
    const id = frame.current;
    const callee = target.callee;
    const type = is<Id<Constant>>(callee) ? callableType(source.program, callee) : source.slot(callee).type;
    let inputs = new IdList<Expression>();
    const split = frame.link.names.elements.split(source.body, id);
    const known = knownFunction(frame, source, variables, target, inputs);
    let method: ExpressionId;
    if (known === null) {
        let value = prepared(frame, source, target);
        if (split && !is<Reference>(frame.link.tree.expressions.at(value))) {
            const binding = frame.link.tree.bindings.add(new Binding(null));
            const loan = !is<Id<Constant>>(callee);
            frame.statement(new Inferred(binding, value, loan));
            value = reference(frame.link.tree, binding);
        }
        giveLoop(frame, inputs, source.layout.valueLooped(type));
        method = member(frame.link.tree, value, "call");
    } else {
        method = known;
    }
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        const given = source.code.body.taken(source.code.body.at(operation.inputs, position));
        const input = source.program.types.parameterType(type, position);
        const access = source.program.types.parameterAccess(type, position);
        const confined = source.program.types.resultBinding(type).count() === 0;
        inputs.append(passed(frame, source, new Argument(given, input, access), confined));
    }
    if (split) {
        const slot = operation.result;
        const resultType = slot === null || !source.completes(id) ? null : source.slot(slot).type;
        const element = source.program.types.parameterType(type, 1);
        const answer = splitCall(frame, method, inputs, element, resultType);
        if (answer !== null) {
            finish(frame, source, variables, id, answer);
        }
        return;
    }
    if (known !== null) {
        giveFrame(frame, source, operation, inputs);
    }
    const result = invoke(frame.link.tree, method, inputs);
    finish(frame, source, variables, id, result);
}

function callableType(program: Program, id: ConstantId): TypeId {
    const constant = program.value(id);
    if (!is<CallableConstant>(constant)) {
        throw new Error("Expected a function");
    }
    return constant.type;
}
