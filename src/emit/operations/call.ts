import { MachineTarget, cloneOf } from "@core/operations/machine";
import { machineCall, exchange } from "./machine.js";
import { positionType } from "../values/position.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { BuiltInTarget, type Call, SlotTarget, ValueTarget } from "@core/operations/call";
import type { ExternalKey, InstanceId, InstanceKey } from "@core/storage/key";
import type { OperationId } from "@core/operations/operation";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { builtError, builtRegExp, builtUnknown, familyList, familyMap, familyPlace, familyText } from "@types/builtins/operations";
import { runtimeLendmut, runtimeMakefailure } from "../../runtime/catalog.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { Assign } from "../../tree/statement.js";
import { type Expression, Reference, Subscript } from "../../tree/expression.js";
import { runtimeCall, runtimeCall2, whichConstructor } from "../adapters/apply.js";
import { deviceCall } from "../adapters/device.js";
import { valueCall } from "./closure.js";
import { type ExpressionId, invoke, invoke1, load, member, reference, typeValue } from "../frame/expression.js";
import { giveFrame } from "../frame/placement.js";
import type { Frame } from "../frame/frame.js";
import { libraryCall } from "../adapters/library.js";
import type { Link } from "../frame/link.js";
import { listCall } from "./list.js";
import { mapCall } from "./map.js";
import { finish, input, passed, seen, variableOf } from "../slots/operand.js";
import { patternCall } from "../values/pattern.js";
import { resourceCall } from "../values/shared.js";
import type { Source } from "../frame/source.js";
import { textCall } from "../values/text.js";
import { valueType } from "../types/typing.js";
import { unknownCall } from "../values/unknown.js";
import type { Variables } from "../slots/variable.js";
import { viewCall } from "../values/view.js";

// The function, or the class that a constructor makes an object of.
function calledInstance(link: mut<Link>, id: InstanceId): ExpressionId {
    const object = link.names.constructors.type(id);
    if (object === null) {
        const binding = link.instance(id);
        return reference(link.tree, binding);
    }
    const type = valueType(link, object);
    return typeValue(link.tree, type);
}

// Mojo refuses two parts of one variable as inputs if one of them is changed. The shared compiler has proved that they are apart.
function apart(frame: mut<Frame>, inputs: IdList<Expression>, changes: Uint32Vector): IdList<Expression> {
    let result = new IdList<Expression>();
    for (let position: uint32 = 0; position < inputs.count(); position += 1) {
        const input = inputs.at(position);
        const whole = changes.at(position) === 0 || is<Reference>(frame.link.tree.expressions.at(input));
        const variable = whole ? null : variableOf(frame, input);
        let twice = false;
        for (let other: uint32 = 0; variable !== null && other < inputs.count(); other += 1) {
            const beside = other === position ? null : variableOf(frame, inputs.at(other));
            if (beside !== null && beside.same(variable)) twice = true;
        }
        if (!twice) {
            result.append(input);
            continue;
        }
        const pointer = runtimeCall(frame.link, runtimeLendmut, input);
        result.append(load(frame.link.tree, pointer, true));
    }
    return move(result);
}

function specialized(link: mut<Link>, index: uint32): ExpressionId {
    const binding = link.host(index);
    return reference(link.tree, binding);
}

// f(a, b), or f(loop, a, b) if the function can start a task or call something that does.
function direct(frame: mut<Frame>, source: Source, operation: Call, id: Id<InstanceKey>): ExpressionId {
    const object = frame.link.names.constructors.type(id);
    const selected = frame.link.gpu.selected(source.program, source.body, frame.current);
    const elements = source.forwardsPosition(operation.result) ? frame.link.names.elements.at(id, 0)
        : frame.link.names.elements.selected(source.body, frame.current);
    const form = elements === null ? null : frame.link.names.elements.form(elements).pair;
    const binding = elements !== null ? frame.link.elementFunction(id, elements) : null;
    const method = frame.link.gpu.device === null ? frame.link.names.methods.name(id) : null;
    let inputs = new IdList<Expression>();
    const number: uint32 = object === null ? 0 : frame.link.names.constructors.number(id);
    if (number !== 0) inputs.append(whichConstructor(frame.link, number));
    if (source.layout.looped(source.layout.bodies.instance(id))) {
        const loop = frame.loop;
        if (loop === null) throw new Error("A function without the loop calls one that needs it");
        inputs.append(loop);
    }
    // By input: one if the function changes it.
    let changes = new Uint32Vector(0xffff_ffff);
    for (let hidden: uint32 = 0; hidden < inputs.count(); hidden += 1) changes.append(0);
    const rows = source.program.instance(id).signature.inputs;
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        const value = source.code.body.taken(source.code.body.at(operation.inputs, position));
        const row = source.program.input(source.program.at(rows, position));
        const given = passed(frame, source, value, row.type, row.content);
        if (form !== null && form.projects(position)) {
            const part = frame.link.tree.expressions.at(given);
            if (!is<Subscript>(part)) throw new Error("Expected a direct element of the selected collection");
            if (position === form.first) {
                inputs.append(part.value);
                changes.append(1);
            }
            inputs.append(part.index);
            changes.append(0);
            continue;
        }
        inputs.append(given);
        changes.append(row.content.mutable() ? 1 : 0);
    }
    let given = apart(frame, inputs, changes);
    giveFrame(frame, source, operation, given);
    if (method !== null) {
        const at: uint32 = source.layout.looped(source.layout.bodies.instance(id)) ? 1 : 0;
        const callee = member(frame.link.tree, given.at(at), method);
        let args = new IdList<Expression>();
        for (let i: uint32 = 0; i < given.count(); i += 1) if (i !== at) args.append(given.at(i));
        return invoke(frame.link.tree, callee, args);
    }
    const callee = binding !== null ? reference(frame.link.tree, binding)
        : selected === null ? calledInstance(frame.link, id) : specialized(frame.link, selected);
    return invoke(frame.link.tree, callee, given);
}

// makefailure(text, place)
function failure(frame: mut<Frame>, source: Source, operation: Call, id: OperationId): ExpressionId {
    const value = source.code.body.taken(source.code.body.at(operation.inputs, 0));
    const text = seen(frame, source, value);
    const place = frame.link.place(source.code.body.row(id).origin);
    return runtimeCall2(frame.link, runtimeMakefailure, text, place);
}

function builtIn(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, target: BuiltInTarget): ExpressionId | null {
    const built = target.operation;
    const family = built.family;
    if (built.same(builtError)) return failure(frame, source, operation, id);
    if (family.same(familyList)) return listCall(frame, source, id, operation, built);
    if (family.same(familyMap)) return mapCall(frame, source, id, operation, target);
    if (family.same(familyText)) return textCall(frame, source, id, operation, target);
    if (family.same(builtRegExp.family)) return patternCall(frame, source, id, operation, built);
    if (family.same(builtUnknown.family)) return unknownCall(frame, source, operation, target);
    if (family.same(familyPlace)) return exchange(frame, source, operation);
    return resourceCall(frame, source, id, operation, target);
}

export function call(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (is<MachineTarget>(target)) {
        const clone = cloneOf(target.operation);
        const layout = source.layout;
        const needs = clone !== null && layout.selected.needsExecutor(layout.bodies.instance(clone));
        // S1 publishes calls without the S7 carrier query. Only rows with
        // no carrier can reach this entry in S1. SA passes its explicit row.
        const value = machineCall(frame, source, id, operation, target, null, needs);
        return finish(frame, source, variables, id, value);
    }
    if (is<BuiltInTarget>(target)) {
        const value = builtIn(frame, source, id, operation, target);
        if (value !== null) finish(frame, source, variables, id, value);
        return;
    }
    if (frame.link.gpu.device !== null) return deviceCall(frame, source, variables, id, operation);
    if (is<SlotTarget>(target)) return viewCall(frame, source, variables, id, operation);
    if (is<ValueTarget>(target)) return valueCall(frame, source, variables, id, operation);
    if (is<Id<InstanceKey>>(target)) {
        const value = direct(frame, source, operation, target);
        const result = operation.result;
        if (result !== null && source.forwardsPosition(result)) {
            const paths = frame.link.names.elements.positions.returns.paths(target.position);
            const type = positionType(frame.link, paths);
            const saved = frame.keep(value, type);
            return frame.settle(result, saved);
        }
        const holder = frame.link.names.elements.positions.holder(source.body, id);
        if (holder !== null) {
            const field = frame.space(holder);
            if (field === null) throw new Error("A returned position without a frame field");
            const wrap = frame.link.tree.expressions.add(intrinsicOptional);
            const save = invoke1(frame.link.tree, wrap, value);
            return frame.statement(new Assign(field, save));
        }
        return finish(frame, source, variables, id, value);
    }
    if (!is<Id<ExternalKey>>(target)) throw new Error("Expected a closed call target");
    libraryCall(frame, source, variables, id, operation);
}
