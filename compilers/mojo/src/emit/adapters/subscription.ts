import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId, InstanceId } from "@core/storage/key";
import { Error, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import {
    runtimeDelivery,
    runtimeFailure,
    runtimeKnown,
    runtimeNewobject,
    runtimeSubscribed,
    runtimeTakeobject,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicBool, intrinsicNoneType } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Protect, Return, type Statement, Variable } from "../../tree/statement.js";
import { conventionOwn, conventionRead, Outcome, Parameter, type Type } from "../../tree/type.js";
import {
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke1,
    load,
    member,
    method0,
    method1,
    reference,
    take,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { movedOut } from "../slots/moved.js";
import { ending } from "../releases/ending.js";
import { nativeCode } from "../types/callbacks.js";
import { valueOf } from "../types/receiver.js";
import { inputForm, loopParameter, origin, pointerTo, valueType } from "../types/typing.js";
import { missingValue, someValue } from "../values/arm.js";
import { applied, runtimeCall, runtimeCalls } from "./apply.js";

// LLD 05 §5. The package owns registration and turns. The sole native
// continuation owns its delivery cell and the stop returned by install.

// Both arities install the same callback and return the same stop type.
export function inputType(link: Link, install: InstanceId, position: uint32): TypeId {
    const signature = link.program.instance(install).signature;
    return link.program.input(link.program.at(signature.inputs, position)).type;
}

function deliveryType(link: mut<Link>): Id<Type> {
    const arc = link.library("std.memory", "ArcPointer");
    const storage = link.runtimeType(runtimeDelivery);
    return link.typeOf1(arc, storage);
}

function entryName(link: mut<Link>, stem: string, id: ExternalId): Id<Binding> {
    return link.tree.bindings.add(new Binding(concat(stem, decimal(id.position))));
}

// The package can hold a late delivery. Only the record's end consumes
// its reference. The callback itself always borrows the delivery cell.
function callback(link: mut<Link>, id: ExternalId, type: TypeId, end: boolean): ExpressionId {
    let inputs = new IdList<Parameter>();
    let body = new IdList<Statement>();
    const at = link.tree.bindings.add(new Binding("context"));
    const none = link.plain(intrinsicNoneType);
    const pointer = pointerTo(link, none, false);
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, at, pointer)));
    if (end ? link.layout.releaseLooped(type) : link.layout.valueLooped(type)) {
        loopParameter(link, inputs);
    }
    const cell = deliveryType(link);
    const address = reference(link.tree, at);
    if (end) {
        const owner = applied(link, runtimeTakeobject, cell, address);
        body.append(link.tree.addStatement(new Evaluate(owner, false)));
    } else {
        const error = link.program.types.parameterType(type, 0);
        const payload = valueType(link, error);
        const argument = link.tree.bindings.add(new Binding("outcome"));
        inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, argument, payload)));
        const owner = applied(link, runtimeKnown, cell, address);
        const holder = load(link.tree, owner, true);
        const target = load(link.tree, holder, true);
        const value = reference(link.tree, argument);
        const moved = take(link.tree, value);
        const call = method1(link.tree, target, "accept", moved);
        body.append(link.tree.addStatement(new Evaluate(call, true)));
    }
    const binding = entryName(link, end ? "end_delivery_" : "deliver_", id);
    const raises = end ? link.layout.releasing.throws(type) : link.layout.selected.facts.failures.value(type);
    const failure = raises ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    const statements = link.tree.block(body);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(null, failure), statements, false, null)));
    return reference(link.tree, binding);
}

function delivery(link: mut<Link>, id: ExternalId, type: TypeId, cell: ExpressionId): ExpressionId {
    const call = callback(link, id, type, false);
    const end = link.layout.releasing.has(type) ? callback(link, id, type, true) : null;
    return supplied(link, type, cell, call, end);
}

// Both driver slots own one reference to the cell for each supplied callback.
export function supplied(
    link: mut<Link>,
    type: TypeId,
    cell: ExpressionId,
    call: ExpressionId,
    end: ExpressionId | null,
): ExpressionId {
    const copy = method0(link.tree, cell, "copy");
    let fields = new IdList<Expression>();
    fields.append(runtimeCall(link, runtimeNewobject, copy));
    fields.append(call);
    if (end !== null) {
        fields.append(end);
    }
    const name = link.nativeRecord(type);
    const from = origin(link, false);
    const form = link.typeOf1(name, from);
    const constructor = typeValue(link.tree, form);
    const record = invoke(link.tree, constructor, fields);
    const held = runtimeCall(link, runtimeNewobject, record);
    return valueOf(link, type, nativeCode, held, null);
}

// After delivery only end the stop. On cancellation invoke it before
// ending it, including if detach raises.
export function retire(link: mut<Link>, name: Id<Binding>, stop: TypeId): ExpressionId {
    let inputs = new IdList<Parameter>();
    const action = link.tree.bindings.add(new Binding("stop"));
    const type = valueType(link, stop);
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, action, type)));
    const loop = loopParameter(link, inputs);
    const pending = link.tree.bindings.add(new Binding("pending"));
    const flag = link.plain(intrinsicBool);
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, pending, flag)));
    let inside = new IdList<Statement>();
    const receiver = reference(link.tree, action);
    const callee = member(link.tree, receiver, "call");
    const call = link.layout.valueLooped(stop) ? invoke1(link.tree, callee, loop) : invoke0(link.tree, callee);
    inside.append(link.tree.addStatement(new Evaluate(call, true)));
    const cancel = link.tree.block(inside);
    let work = new IdList<Statement>();
    const check = reference(link.tree, pending);
    work.append(link.tree.addStatement(new If(check, cancel, null)));
    let cleanup = new IdList<Statement>();
    const place = reference(link.tree, action);
    const moved = movedOut(link, stop, place);
    const release = ending(link, stop, moved, loop);
    cleanup.append(link.tree.addStatement(release));
    const run = link.tree.block(work);
    const finish = link.tree.block(cleanup);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Protect(run, null, finish)));
    const failure = link.runtimeType(runtimeFailure);
    const parameters = link.tree.parameters.run(inputs);
    const statements = link.tree.block(body);
    link.item(new FunctionItem(name, new Routine(parameters, new Outcome(null, failure), statements, false, null)));
    return reference(link.tree, name);
}

function adapter(link: mut<Link>, id: ExternalId, install: InstanceId): Id<Binding> {
    const signature = link.program.external(id).signature;
    const question = inputType(link, install, 2);
    const deliver = inputType(link, install, 3);
    const stop = link.program.instance(install).signature.result;
    let inputs = new IdList<Parameter>();
    let given = new IdList<Expression>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const row = link.program.input(link.program.at(signature.inputs, i));
        const form = inputForm(link, row.type, row.content);
        const name = link.tree.bindings.add(new Binding(concat("arg", decimal(i))));
        inputs.append(link.tree.parameters.add(new Parameter(form.convention, name, form.type)));
        const place = reference(link.tree, name);
        const moved = movedOut(link, row.type, place);
        given.append(i === 2 ? someValue(link, row.type, question, moved) : moved);
    }
    if (signature.inputs.count === 2) {
        given.append(missingValue(link, question));
    }
    const loop = loopParameter(link, inputs);
    let body = new IdList<Statement>();
    const cell = link.tree.bindings.add(new Binding("cell"));
    const type = deliveryType(link);
    const form = typeValue(link.tree, type);
    const definition = link.runtime(runtimeDelivery);
    const make = reference(link.tree, definition);
    const initial = invoke0(link.tree, make);
    const owner = invoke1(link.tree, form, initial);
    body.append(link.tree.addStatement(new Variable(cell, type, owner)));
    const state = reference(link.tree, cell);
    const deliverValue = delivery(link, id, deliver, state);
    let argumentsList = new IdList<Expression>();
    if (link.layout.looped(link.layout.bodies.instance(install))) {
        argumentsList.append(loop);
    }
    for (let i: uint32 = 0; i < given.count(); i += 1) {
        argumentsList.append(given.at(i));
    }
    argumentsList.append(deliverValue);
    const selected = link.instance(install);
    const entry = reference(link.tree, selected);
    const installed = invoke(link.tree, entry, argumentsList);
    let parts = new IdList<Expression>();
    parts.append(integer(link.tree, link.names.frames.count() + 1));
    parts.append(reference(link.tree, cell));
    parts.append(installed);
    const drop = entryName(link, "retire_stop_", id);
    parts.append(retire(link, drop, stop));
    const task = runtimeCalls(link, runtimeSubscribed, parts);
    body.append(link.tree.addStatement(new Return(task)));
    const result = valueType(link, signature.result);
    const failure = link.runtimeType(runtimeFailure);
    const parameters = link.tree.parameters.run(inputs);
    const statements = link.tree.block(body);
    const name = entryName(link, "subscribe_", id);
    link.item(new FunctionItem(name, new Routine(parameters, new Outcome(result, failure), statements, false, null)));
    return name;
}

export function subscribe(
    link: mut<Link>,
    id: ExternalId,
    loop: ExpressionId | null,
    given: IdList<Expression>,
): ExpressionId {
    const install = link.layout.selected.facts.driver.install;
    if (install === null || loop === null) {
        throw new Error("Selected task suspension lacks its installer or caller executor");
    }
    let position = link.localAdapters.lookup(id.position, 0);
    if (position === null) {
        const inside = link.inside;
        link.inside = false;
        position = adapter(link, id, install).position;
        link.inside = inside;
        link.localAdapters.insert(id.position, 0, position);
    }
    let actual = new IdList<Expression>();
    for (let i: uint32 = 0; i < given.count(); i += 1) {
        actual.append(given.at(i));
    }
    actual.append(loop);
    const name = reference(link.tree, new Id<Binding>(position));
    return invoke(link.tree, name, actual);
}
