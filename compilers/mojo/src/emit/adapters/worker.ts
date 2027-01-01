import { protocolChanges } from "../frame/origins.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId, InstanceId } from "@core/storage/key";
import { Error, is } from "@platform/core";
import type { mut, uint32 } from "@platform/core";
import { kindVoid } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { invoke0, invoke1, invoke2, member, method0, named, reference, take, typeValue } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { ending, fieldEnding, takenField } from "../releases/ending.js";
import { add } from "../releases/stepped.js";
import { movedOut } from "../slots/moved.js";
import { changesLoans, readsLoans, valueType, workerResult } from "../types/typing.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeOutcome, runtimeTransfer } from "../../runtime/catalog.js";
import type { Block } from "../../tree/block.js";
import { Binding } from "../../tree/binding.js";
import { Invoke, receiver, Reference } from "../../tree/expression.js";
import { copyNever, ElementTrait, FunctionItem, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, Handler, Protect, Return } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import { conventionEnd, conventionOwn, Outcome, Parameter } from "../../tree/type.js";
import type { Type } from "../../tree/type.js";

// Part 5 §13. The same consuming job feeds the pool and the dedicated start.

function field(link: mut<Link>, name: string): ExpressionId {
    const self = link.tree.addExpression(receiver);
    return member(link.tree, self, name);
}

// A refused or cancelled job still owns its entire environment.
function abandoned(link: mut<Link>, operation: TypeId): Method | null {
    let body = new IdList<Statement>();
    if (link.layout.releasing.requiresPlan(operation)) {
        const action = field(link, "operation");
        const end = fieldEnding(link, operation, action, null);
        add(link, body, end);
    }
    if (body.count() === 0) {
        return null;
    }
    const empty = link.tree.parameters.run(new IdList<Parameter>());
    const block = link.tree.block(body);
    return new Method(
        "__deinit__",
        conventionEnd,
        null,
        new Routine(empty, new Outcome(null, null), block, false, null),
    );
}

// The function is closed over the result type, never over the submitting loop.
function keep(link: mut<Link>, result: TypeId, value: ExpressionId, id: ExternalId): ExpressionId {
    if (!link.layout.releasing.requiresPlan(result)) {
        return value;
    }
    const type = valueType(link, result);
    const name = link.tree.bindings.add(new Binding("value"));
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, name, type)));
    const input = reference(link.tree, name);
    const owned = movedOut(link, result, input);
    const end = ending(link, result, owned, null);
    let body = new IdList<Statement>();
    add(link, body, end);
    const params = link.tree.parameters.run(inputs);
    const routine = new Routine(params, new Outcome(null, null), link.tree.block(body), false, null);
    const target = link.tree.bindings.add(new Binding(concat("retire_result_", decimal(id.position))));
    link.item(new FunctionItem(target, routine));
    const wrapper = workerResult(link, result);
    const make = typeValue(link.tree, wrapper);
    const retire = reference(link.tree, target);
    return invoke2(link.tree, make, value, retire);
}

function perform(
    link: mut<Link>,
    operation: TypeId,
    result: Id<Type>,
    id: ExternalId,
    scopedWorker: InstanceId | null,
): Block {
    let statements = new IdList<Statement>();
    const place = field(link, "operation");
    // A consuming call or a selected worker entry owns release, including on failure.
    const ends =
        scopedWorker === null && link.layout.releasing.requiresPlan(operation) && !link.program.callableOnce(operation);
    const action = ends ? takenField(link, operation, place, statements) : place;
    let call: ExpressionId;
    if (scopedWorker !== null) {
        const entry = link.instance(scopedWorker);
        const callee = reference(link.tree, entry);
        const job = movedOut(link, operation, action);
        call = invoke1(link.tree, callee, job);
    } else {
        call = method0(link.tree, action, link.layout.launched(operation) ? launchName : "call");
    }
    const output = link.program.types.resultType(operation);
    const make = typeValue(link.tree, result);
    let body = new IdList<Statement>();
    let value = call;
    if (link.program.types.kind(output).same(kindVoid)) {
        add(link, body, new Evaluate(call, true));
        const type = valueType(link, output);
        const none = typeValue(link.tree, type);
        value = invoke0(link.tree, none);
    }
    const kept = keep(link, output, value, id);
    const success = invoke1(link.tree, make, kept);
    add(link, body, new Return(success));

    let cleanup = new IdList<Statement>();
    if (ends) {
        const release = fieldEnding(link, operation, action, null);
        add(link, cleanup, release);
    }
    const block = link.tree.block(body);
    const last = cleanup.count() === 0 ? null : link.tree.block(cleanup);
    const failure = link.tree.bindings.add(new Binding("failure"));
    const error = reference(link.tree, failure);
    const moved = take(link.tree, error);
    const problem = named(link.tree, "failure", moved);
    const report = invoke1(link.tree, make, problem);
    let catchBody = new IdList<Statement>();
    add(link, catchBody, new Return(report));
    const handler = new Handler(failure, link.tree.block(catchBody));
    if (last === null) {
        add(link, statements, new Protect(block, handler, null));
        return link.tree.block(statements);
    }
    let protectedCall = new IdList<Statement>();
    add(link, protectedCall, new Protect(block, null, last));
    const guarded = link.tree.block(protectedCall);
    add(link, statements, new Protect(guarded, handler, null));
    return link.tree.block(statements);
}

function runMethod(
    link: mut<Link>,
    operation: TypeId,
    result: Id<Type>,
    id: ExternalId,
    scopedWorker: InstanceId | null,
): Method {
    if (scopedWorker === null && link.layout.valueLooped(operation) && !link.layout.launched(operation)) {
        throw new Error("A fresh worker is missing its checked launch");
    }
    const name = link.runtime(runtimeOutcome);
    const report = link.typeOf1(name, result);
    const block = perform(link, operation, report, id, scopedWorker);
    const empty = link.tree.parameters.run(new IdList<Parameter>());
    return new Method("run", conventionEnd, null, new Routine(empty, new Outcome(report, null), block, false, null));
}

// A scoped worker retains the origins of the selected callable. Its
// borrowed referents stay live until the invoking body has joined it.
function transfer(link: mut<Link>, id: ExternalId, operation: TypeId, scopedWorker: InstanceId | null): Id<Binding> {
    const result = link.program.types.resultType(operation);
    const inside = link.inside;
    link.inside = true;
    const action = valueType(link, operation);
    link.inside = false;
    const answer = workerResult(link, result);
    const associated = new ElementTrait(link.runtime(runtimeTransfer), answer, "Result", null);
    const mutableLoans = changesLoans(link, operation);
    const form = new StructForm(
        readsLoans(link, operation),
        protocolChanges(link, mutableLoans),
        copyNever,
        null,
        associated,
    );
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("operation", action)));
    let methods = new IdList<Method>();
    const run = runMethod(link, operation, answer, id, scopedWorker);
    methods.append(link.tree.methods.add(run));
    const end = abandoned(link, operation);
    if (end !== null) {
        methods.append(link.tree.methods.add(end));
    }
    const prefix = scopedWorker === null ? "Transfer_" : "ScopedTransfer_";
    const name = link.tree.bindings.add(new Binding(concat(prefix, decimal(id.position))));
    const data = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(name, form, data, functions, null));
    link.inside = inside;
    return name;
}

// The caller has already taken this argument. Do not move its captures again.
export function boundedWorker(
    link: mut<Link>,
    id: ExternalId,
    value: ExpressionId,
    input: uint32,
    scopedWorker: InstanceId | null,
): ExpressionId {
    // The single driver entry and the direct form can share an external and input.
    const offset: uint32 = scopedWorker === null ? 0 : link.program.external(id).signature.inputs.count;
    const key = input + 1 + offset;
    let position = link.localAdapters.lookup(id.position, key);
    if (position === null) {
        const signature = link.program.external(id).signature;
        const operation = link.program.input(link.program.at(signature.inputs, input)).type;
        position = transfer(link, id, operation, scopedWorker).position;
        link.localAdapters.insert(id.position, key, position);
    }
    const constructor = reference(link.tree, new Id<Binding>(position));
    return invoke1(link.tree, constructor, value);
}

// The bridge and the constructor refer to the same module-local binding.
export function workType(link: mut<Link>, work: ExpressionId): Id<Type> {
    const call = link.tree.expressions.at(work);
    if (!is<Invoke>(call)) {
        throw new Error("Expected a work constructor");
    }
    const callee = link.tree.expressions.at(call.callee);
    if (!is<Reference>(callee)) {
        throw new Error("Expected a concrete work type");
    }
    const binding = callee.binding;
    return link.plain(binding);
}

// The call on a thread of its own, without the executor of a caller.
export const launchName = "launch";
