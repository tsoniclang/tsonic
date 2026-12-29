// LLD 05 §§3–6. The driver owns admission and scheduling. Poll and end
// borrow their executor on entry. The callbacks own only the root cell.
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { OperationId } from "@core/operations/operation";
import type { InstanceId } from "@core/storage/key";
import { Error, move, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldRun } from "../../layout/class.js";
import { concat, decimal } from "../../platform/format.js";
import {
    runtimeAddress,
    runtimeBackgroundroot,
    runtimeEndframe,
    runtimeEndroot,
    runtimeFailure,
    runtimeKnown,
    runtimePollroot,
    runtimeRetainroot,
    runtimeRoot,
    runtimeRootrights,
    runtimeTakeobject,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicNoneType } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import {
    Assign,
    Evaluate,
    Handler,
    If,
    Inferred,
    Protect,
    Raise,
    Return,
    type Statement,
    Variable,
} from "../../tree/statement.js";
import { conventionOwn, conventionRead, Outcome, Parameter, type Type } from "../../tree/type.js";
import {
    type ExpressionId,
    invoke,
    invoke1,
    invoke2,
    invoke3,
    load,
    member,
    method0,
    method2,
    reference,
    take,
    truth,
    typeValue,
} from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { ending } from "../releases/ending.js";
import { emptiedRecord, movedOut } from "../slots/moved.js";
import { closeFrames, stepFrames } from "../types/frames.js";
import { loopParameter, pointerTo, valueType } from "../types/typing.js";
import { applied, runtimeCall3, runtimeCalls } from "./apply.js";
import { inputType, retire, supplied } from "./subscription.js";

const keep: uint32 = 0;
const transfer: uint32 = 1;
const statement: uint32 = 2;

function cellType(link: mut<Link>): Id<Type> {
    const arc = link.library("std.memory", "ArcPointer");
    const storage = link.runtimeType(runtimeRoot);
    return link.typeOf1(arc, storage);
}

function dispatch(link: mut<Link>, name: string): ExpressionId {
    const binding = link.common(name);
    return reference(link.tree, binding);
}

function right(link: Link, pair: TypeId, name: string): TypeId {
    const fields = fieldRun(link.program, pair);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const row = fieldAt(link.program, pair, i);
        if (row.name === name) {
            return row.type;
        }
    }
    throw new Error("A selected frame result lacks a checked right");
}

function routine(
    link: mut<Link>,
    binding: Id<Binding>,
    inputs: IdList<Parameter>,
    body: IdList<Statement>,
    outcome: Outcome,
): void {
    const parameters = link.tree.parameters.run(inputs);
    const block = link.tree.block(body);
    link.item(new FunctionItem(binding, new Routine(parameters, outcome, block, false, null)));
}

function callback(link: mut<Link>, type: TypeId, poll: boolean, end: boolean): ExpressionId {
    const key: uint32 = poll ? (end ? 4 : 3) : end ? 6 : 5;
    const known = link.admissions.lookup(type.position, key);
    if (known !== null) {
        return reference(link.tree, new Id<Binding>(known));
    }
    let inputs = new IdList<Parameter>();
    let body = new IdList<Statement>();
    const context = link.tree.bindings.add(new Binding("context"));
    const none = link.plain(intrinsicNoneType);
    const pointer = pointerTo(link, none, false);
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, context, pointer)));
    const address = reference(link.tree, context);
    const cell = cellType(link);
    let result: Id<Type> | null = null;
    if (end) {
        if (link.layout.releaseLooped(type)) {
            loopParameter(link, inputs);
        }
        const value = applied(link, runtimeTakeobject, cell, address);
        body.append(link.tree.addStatement(new Evaluate(value, false)));
    } else {
        if (!link.layout.valueLooped(type)) {
            throw new Error("A selected frame callback lacks its owner executor");
        }
        const loop = loopParameter(link, inputs);
        const owner = applied(link, runtimeKnown, cell, address);
        const root = load(link.tree, owner, true);
        const entry = dispatch(link, poll ? stepFrames : closeFrames);
        const call = runtimeCall3(link, poll ? runtimePollroot : runtimeEndroot, root, loop, entry);
        if (poll) {
            const output = link.program.types.resultType(type);
            result = valueType(link, output);
            body.append(link.tree.addStatement(new Return(call)));
        } else {
            body.append(link.tree.addStatement(new Evaluate(call, true)));
        }
    }
    const label = poll ? "poll_root" : "end_root";
    const name = link.tree.bindings.add(new Binding(end ? concat("release_", label) : label));
    const raises = end ? link.layout.releasing.throws(type) : link.layout.selected.failures.value(type);
    const failure = raises ? link.runtimeType(runtimeFailure) : null;
    routine(link, name, inputs, body, new Outcome(result, failure));
    link.admissions.insert(type.position, key, name.position);
    return reference(link.tree, name);
}

function accept(link: mut<Link>, frame: InstanceId, root: ExpressionId, loop: ExpressionId): ExpressionId {
    let given = new IdList<Expression>();
    if (link.layout.looped(link.layout.bodies.instance(frame))) {
        given.append(loop);
    }
    for (let i: uint32 = 0; i < 2; i += 1) {
        const type = inputType(link, frame, i);
        const call = callback(link, type, i === 0, false);
        const end = link.layout.releasing.has(type) ? callback(link, type, i === 0, true) : null;
        given.append(supplied(link, type, root, call, end));
    }
    // A retained owner and a transferred background task already have their liveness policy.
    given.append(truth(link.tree, false));
    const entry = link.instance(frame);
    const callee = reference(link.tree, entry);
    return invoke(link.tree, callee, given);
}

function signal(link: mut<Link>, type: TypeId, drop: boolean): ExpressionId {
    const key: uint32 = drop ? 8 : 7;
    const known = link.admissions.lookup(type.position, key);
    if (known !== null) {
        return reference(link.tree, new Id<Binding>(known));
    }
    let inputs = new IdList<Parameter>();
    let body = new IdList<Statement>();
    const action = link.tree.bindings.add(new Binding("wake"));
    const form = valueType(link, type);
    inputs.append(link.tree.parameters.add(new Parameter(drop ? conventionOwn : conventionRead, action, form)));
    const value = reference(link.tree, action);
    if (drop) {
        const moved = movedOut(link, type, value);
        const release = ending(link, type, moved, null);
        body.append(link.tree.addStatement(release));
    } else {
        const call = method0(link.tree, value, "call");
        body.append(link.tree.addStatement(new Evaluate(call, true)));
    }
    const name = link.tree.bindings.add(new Binding(drop ? "release_wake" : "wake_root"));
    const failure = link.runtimeType(runtimeFailure);
    routine(link, name, inputs, body, new Outcome(null, failure));
    link.admissions.insert(type.position, key, name.position);
    return reference(link.tree, name);
}

function retireStop(link: mut<Link>, type: TypeId): ExpressionId {
    const known = link.admissions.lookup(type.position, 9);
    if (known !== null) {
        return reference(link.tree, new Id<Binding>(known));
    }
    const name = link.tree.bindings.add(new Binding("retire_root_stop"));
    link.admissions.insert(type.position, 9, name.position);
    return retire(link, name, type);
}

function rights(link: mut<Link>, pair: TypeId, value: ExpressionId, root: ExpressionId): ExpressionId {
    const wake = right(link, pair, "wake");
    const stop = right(link, pair, "stop");
    const notify = member(link.tree, value, "wake");
    let given = new IdList<Expression>();
    given.append(root);
    given.append(movedOut(link, wake, notify));
    given.append(signal(link, wake, false));
    given.append(signal(link, wake, true));
    given.append(retireStop(link, stop));
    return runtimeCalls(link, runtimeRootrights, given);
}

function refusal(link: mut<Link>, task: ExpressionId, loop: ExpressionId, retain: boolean): Handler {
    const error = link.tree.bindings.add(new Binding("failure"));
    const name = reference(link.tree, error);
    const failure = take(link.tree, name);
    const close = dispatch(link, closeFrames);
    let body = new IdList<Statement>();
    if (retain) {
        const value = take(link.tree, task);
        const callee = member(link.tree, value, "refused");
        const failed = invoke3(link.tree, callee, loop, close, failure);
        body.append(link.tree.addStatement(new Return(failed)));
    } else {
        let raise = new IdList<Statement>();
        raise.append(link.tree.addStatement(new Raise(failure)));
        let cleanup = new IdList<Statement>();
        const release = runtimeCall3(link, runtimeEndframe, task, loop, close);
        cleanup.append(link.tree.addStatement(new Evaluate(release, true)));
        const raised = link.tree.block(raise);
        const released = link.tree.block(cleanup);
        body.append(link.tree.addStatement(new Protect(raised, null, released)));
    }
    const block = link.tree.block(body);
    return new Handler(error, block);
}

function admission(
    link: mut<Link>,
    task: ExpressionId,
    loop: ExpressionId,
    frame: InstanceId,
    retain: boolean,
): IdList<Statement> {
    let body = new IdList<Statement>();
    const cell = link.tree.bindings.add(new Binding("root"));
    const form = cellType(link);
    const arc = typeValue(link.tree, form);
    const ctor = link.runtime(runtimeRoot);
    const callee = reference(link.tree, ctor);
    const flag = truth(link.tree, retain);
    const empty = invoke1(link.tree, callee, flag);
    const owner = invoke1(link.tree, arc, empty);
    body.append(link.tree.addStatement(new Variable(cell, form, owner)));
    const root = reference(link.tree, cell);
    const pair = link.program.instance(frame).signature.result;
    const record = valueType(link, pair);
    const result = link.tree.bindings.add(new Binding("rights"));
    body.append(link.tree.addStatement(new Variable(result, record, null)));
    const value = reference(link.tree, result);
    const call = accept(link, frame, root, loop);
    let work = new IdList<Statement>();
    work.append(link.tree.addStatement(new Assign(value, call)));
    const inside = link.tree.block(work);
    const handler = refusal(link, task, loop, retain);
    body.append(link.tree.addStatement(new Protect(inside, handler, null)));
    const registration = rights(link, pair, value, root);
    const stop = right(link, pair, "stop");
    const action = member(link.tree, value, "stop");
    const moved = movedOut(link, stop, action);
    const target = retain ? take(link.tree, task) : task;
    const install = retain ? runtimeRetainroot : runtimeBackgroundroot;
    const published = runtimeCall3(link, install, target, registration, moved);
    const installed = link.tree.bindings.add(new Binding("installed"));
    body.append(link.tree.addStatement(new Inferred(installed, published, false)));
    const end = emptiedRecord(link, pair, value);
    body.append(link.tree.addStatement(end));
    const output = reference(link.tree, installed);
    const answer = retain ? take(link.tree, output) : movedOut(link, stop, output);
    body.append(link.tree.addStatement(new Return(answer)));
    return move(body);
}

function report(link: mut<Link>, loop: ExpressionId): Handler {
    const id = link.layout.selected.driver.report;
    if (id === null) {
        throw new Error("A background statement requires the selected failure report");
    }
    const error = link.tree.bindings.add(new Binding("failure"));
    const name = reference(link.tree, error);
    let given = new IdList<Expression>();
    if (link.layout.looped(link.layout.bodies.instance(id))) {
        given.append(loop);
    }
    given.append(take(link.tree, name));
    given.append(truth(link.tree, true));
    const entry = link.instance(id);
    const callee = reference(link.tree, entry);
    const call = invoke(link.tree, callee, given);
    let body = new IdList<Statement>();
    body.append(link.tree.addStatement(new Evaluate(call, true)));
    const block = link.tree.block(body);
    return new Handler(error, block);
}

function adapter(link: mut<Link>, task: TypeId, mode: uint32): Id<Binding> {
    const known = link.admissions.lookup(task.position, mode);
    if (known !== null) {
        return new Id<Binding>(known);
    }
    const frame = link.layout.selected.driver.frame;
    if (frame === null) {
        throw new Error("A started task lacks its selected frame");
    }
    const pair = link.program.instance(frame).signature.result;
    const stop = right(link, pair, "stop");
    const arg = link.tree.bindings.add(new Binding("task"));
    const type = valueType(link, task);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, arg, type)));
    const loop = loopParameter(link, inputs);
    let body = new IdList<Statement>();
    const value = reference(link.tree, arg);
    const moved = take(link.tree, value);
    let result: Id<Type> | null = null;
    if (mode === keep) {
        const pending = method0(link.tree, value, "unclaimed");
        const acceptBody = admission(link, value, loop, frame, true);
        const work = link.tree.block(acceptBody);
        body.append(link.tree.addStatement(new If(pending, work, null)));
        body.append(link.tree.addStatement(new Return(moved)));
        result = type;
    } else if (mode === transfer) {
        const close = dispatch(link, closeFrames);
        const home = method2(link.tree, moved, "takeover", loop, close);
        const at = link.tree.bindings.add(new Binding("at"));
        const address = link.runtimeType(runtimeAddress);
        body.append(link.tree.addStatement(new Variable(at, address, home)));
        const target = reference(link.tree, at);
        const work = admission(link, target, loop, frame, false);
        for (let i: uint32 = 0; i < work.count(); i += 1) {
            body.append(work.at(i));
        }
        result = valueType(link, stop);
    } else {
        const shared = adapter(link, task, transfer);
        const callee = reference(link.tree, shared);
        const call = invoke2(link.tree, callee, moved, loop);
        const release = ending(link, stop, call, loop);
        let actions = new IdList<Statement>();
        actions.append(link.tree.addStatement(release));
        const work = link.tree.block(actions);
        const failure = report(link, loop);
        body.append(link.tree.addStatement(new Protect(work, failure, null)));
    }
    const stem = mode === keep ? "retain_" : mode === transfer ? "background_" : "launch_";
    const name = link.tree.bindings.add(new Binding(concat(stem, decimal(task.position))));
    const failure = mode === transfer ? link.runtimeType(runtimeFailure) : null;
    routine(link, name, inputs, body, new Outcome(result, failure));
    link.admissions.insert(task.position, mode, name.position);
    return name;
}

function start(
    link: mut<Link>,
    task: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
    mode: uint32,
): ExpressionId {
    if (loop === null) {
        throw new Error("A checked task admission lacks its caller executor");
    }
    const inside = link.inside;
    link.inside = false;
    const binding = adapter(link, task, mode);
    link.inside = inside;
    const callee = reference(link.tree, binding);
    return invoke2(link.tree, callee, value, loop);
}

export function handoff(
    link: mut<Link>,
    task: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
    discard: boolean,
): ExpressionId {
    return start(link, task, value, loop, discard ? statement : transfer);
}

export function retained(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    type: TypeId,
    value: ExpressionId,
): ExpressionId {
    if (!source.layout.demand.retainsTask(source.body, id)) {
        return value;
    }
    return start(frame.link, type, value, frame.loop, keep);
}
