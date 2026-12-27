import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureBuild } from "@core/operations/build";
import { type Call, ValueTarget } from "@core/operations/call";
import { CallableConstant, type Constant, type ConstantId } from "@core/storage/constant";
import type { BodyId, ClosureId, ClosureKey, InstanceKey } from "@core/storage/key";
import type { OperationId } from "@core/operations/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeKnown, runtimeNewobject, runtimeObjectof } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";
import { applied, runtimeCall } from "../adapters/apply.js";
import { plainFunction, valueOf } from "../types/dispatch.js";
import { objectName, captureCount, nameOnly, captureName, captureSlot, environmentType } from "../types/environment.js";
import { type ExpressionId, invoke, invoke0, member, method0, method1, named, reference, truth, typeValue } from "../frame/expression.js";
import { type Frame, Result } from "../frame/frame.js";
import { finish, give, passed, stored, taken } from "../slots/operand.js";
import { giveFrame } from "../frame/placement.js";
import type { Source } from "../frame/source.js";
import { fixedSlot } from "../types/fixed.js";
import { storeType } from "../types/typing.js";
import type { Variables } from "../slots/variable.js";


// add_captures(count=lend(count), name=name^)
function captured(frame: mut<Frame>, source: Source, operation: ClosureBuild): ExpressionId {
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.captures.count; position += 1) {
        const value = source.code.body.capture(source.code.body.at(operation.captures, position)).value;
        const slot = captureSlot(source.program, operation.body, position);
        const given = stored(frame, source, value, slot.type, slot.content);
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
    if (operation.captures.count === 0) return truth(frame.link.tree, false);
    const type = fixedSlot(frame.link, operation.result);
    if (type === null) throw new Error("A device closure without a fixed function");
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
    const object = runtimeCall(frame.link, own ? runtimeNewobject : runtimeObjectof, place);
    const value = valueOf(frame.link, type, number, object, null);
    give(frame, source, variables, operation.result, new Result(value, false));
}

// The loop of the thread as the first input of a call that needs it.
export function giveLoop(frame: Frame, inputs: mut<IdList<Expression>>, looped: boolean): void {
    if (!looped) return;
    const loop = frame.loop;
    if (loop === null) throw new Error("A function without the loop calls one that needs it");
    inputs.append(loop);
}

// The function behind a value that the compiler has followed. Its environment and the loop are its first inputs.
function knownFunction(frame: mut<Frame>, source: Source, body: BodyId, target: ValueTarget, inputs: mut<IdList<Expression>>): ExpressionId {
    const value = nameOnly(source, target) ? null : taken(frame, source, target.callee);
    const selected = frame.link.gpu.selected(source.program, source.body, frame.current);
    if (is<Id<InstanceKey>>(body)) {
        giveLoop(frame, inputs, source.layout.looped(source.layout.bodies.instance(body)));
        const binding = selected === null ? frame.link.instance(body) : frame.link.host(selected);
        return reference(frame.link.tree, binding);
    }
    if (value !== null && captureCount(source.program, body) !== 0) {
        const type = environmentType(frame.link, body);
        const object = member(frame.link.tree, value, objectName);
        inputs.append(applied(frame.link, runtimeKnown, type, object));
    }
    giveLoop(frame, inputs, source.layout.looped(source.layout.bodies.closure(body)));
    const binding = selected === null ? frame.link.closure(body) : frame.link.host(selected);
    return reference(frame.link.tree, binding);
}

// f.call(loop, a, b), or a direct call if it is known which function the value is
export function valueCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<ValueTarget>(target)) throw new Error("Expected a call of a function value");
    const callee = target.callee;
    const type = is<Id<Constant>>(callee) ? callableType(source.program, callee) : source.slot(callee).type;
    let inputs = new IdList<Expression>();
    const known = target.known;
    const body = is<Id<InstanceKey>>(known) || is<Id<ClosureKey>>(known) ? known : null;
    let method: ExpressionId;
    if (body === null) {
        const value = taken(frame, source, callee);
        giveLoop(frame, inputs, source.layout.valueLooped(type));
        method = member(frame.link.tree, value, "call");
    } else method = knownFunction(frame, source, body, target, inputs);
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        const given = source.code.body.taken(source.code.body.at(operation.inputs, position));
        const input = source.program.types.parameterType(type, position);
        const access = source.program.types.parameterAccess(type, position);
        inputs.append(passed(frame, source, given, input, access));
    }
    if (body !== null) giveFrame(frame, source, operation, inputs);
    const result = invoke(frame.link.tree, method, inputs);
    finish(frame, source, variables, id, result);
}

function callableType(program: Program, id: ConstantId): TypeId {
    const constant = program.value(id);
    if (!is<CallableConstant>(constant)) throw new Error("Expected a function");
    return constant.type;
}
