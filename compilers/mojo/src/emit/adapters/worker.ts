// Part 5 §13. The same consuming job feeds the pool and the dedicated start.
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindVoid } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { runtimeLoop, runtimeOutcome, runtimeTransfer } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Invoke, receiver, Reference } from "../../tree/expression.js";
import { copyNever, ElementTrait, FunctionItem, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, Handler, Protect, Return, type Statement, Variable } from "../../tree/statement.js";
import { conventionEnd, conventionOwn, Outcome, Parameter, type Type } from "../../tree/type.js";
import {
    type ExpressionId,
    invoke0,
    invoke1,
    invoke2,
    member,
    method0,
    method1,
    named,
    reference,
    take,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { ending } from "../releases/ending.js";
import { add } from "../releases/stepped.js";
import { changesLoans, readsLoans, typeOf1, valueType, workerResult } from "../types/typing.js";

function field(link: mut<Link>, name: string): ExpressionId {
    const self = link.tree.expressions.add(receiver);
    return member(link.tree, self, name);
}

// A refused or cancelled job still owns its entire environment.
function abandoned(link: mut<Link>, operation: TypeId): Method | null {
    let body = new IdList<Statement>();
    if (link.layout.releasing.requiresPlan(operation)) {
        const action = field(link, "operation");
        const moved = take(link.tree, action);
        const end = ending(link, operation, moved, null);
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

// Delivery transfers the underlying result out of its last-owner wrapper.
export function delivery(link: mut<Link>, result: TypeId, value: ExpressionId): ExpressionId {
    if (!link.layout.releasing.requiresPlan(result)) {
        return value;
    }
    return method0(link.tree, value, "open");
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
    const owned = take(link.tree, input);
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
    loop: ExpressionId | null,
    result: Id<Type>,
    id: ExternalId,
): Statement {
    const action = field(link, "operation");
    const call = loop === null ? method0(link.tree, action, "call") : method1(link.tree, action, "call", loop);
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
    if (link.layout.releasing.requiresPlan(operation)) {
        const moved = take(link.tree, action);
        const release = ending(link, operation, moved, null);
        add(link, cleanup, release);
    }
    if (loop !== null) {
        const moved = take(link.tree, loop);
        const finish = method0(link.tree, moved, "end");
        add(link, cleanup, new Evaluate(finish, true));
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
        return new Protect(block, handler, null);
    }
    let protectedCall = new IdList<Statement>();
    add(link, protectedCall, new Protect(block, null, last));
    const guarded = link.tree.block(protectedCall);
    return new Protect(guarded, handler, null);
}

function runMethod(link: mut<Link>, operation: TypeId, result: Id<Type>, id: ExternalId): Method {
    let body = new IdList<Statement>();
    let loop: ExpressionId | null = null;
    if (link.layout.valueLooped(operation)) {
        if (!link.layout.executor.previous()) {
            throw new Error("A fresh worker is missing its checked launch");
        }
        const name = link.tree.bindings.add(new Binding("worker_loop"));
        const type = link.runtimeType(runtimeLoop);
        const maker = typeValue(link.tree, type);
        const fresh = invoke0(link.tree, maker);
        add(link, body, new Variable(name, type, fresh));
        loop = reference(link.tree, name);
    }
    const name = link.runtime(runtimeOutcome);
    const report = typeOf1(link, name, result);
    const invoke = perform(link, operation, loop, report, id);
    add(link, body, invoke);
    const empty = link.tree.parameters.run(new IdList<Parameter>());
    const block = link.tree.block(body);
    return new Method("run", conventionEnd, null, new Routine(empty, new Outcome(report, null), block, false, null));
}

// A scoped worker retains the origins of the selected callable. Its
// borrowed referents stay live until the invoking body has joined it.
function transfer(link: mut<Link>, id: ExternalId, operation: TypeId): Id<Binding> {
    const result = link.program.types.resultType(operation);
    const inside = link.inside;
    link.inside = true;
    const action = valueType(link, operation);
    link.inside = false;
    const answer = workerResult(link, result);
    const associated = new ElementTrait(link.runtime(runtimeTransfer), answer, "Result");
    const form = new StructForm(
        readsLoans(link, operation),
        changesLoans(link, operation),
        copyNever,
        null,
        associated,
    );
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("operation", action)));
    let methods = new IdList<Method>();
    const run = runMethod(link, operation, answer, id);
    methods.append(link.tree.methods.add(run));
    const end = abandoned(link, operation);
    if (end !== null) {
        methods.append(link.tree.methods.add(end));
    }
    const name = link.tree.bindings.add(new Binding(concat("Transfer_", decimal(id.position))));
    const data = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(name, form, data, functions, null));
    link.inside = inside;
    return name;
}

export function worker(link: mut<Link>, id: ExternalId, inputs: IdList<Expression>): ExpressionId {
    const signature = link.program.external(id).signature;
    const operation = link.program.input(link.program.at(signature.inputs, 0)).type;
    const name = transfer(link, id, operation);
    const constructor = reference(link.tree, name);
    const job = take(link.tree, inputs.at(0));
    return invoke1(link.tree, constructor, job);
}

// The caller has already taken this argument. Do not move its captures again.
export function boundedWorker(
    link: mut<Link>,
    id: ExternalId,
    operation: TypeId,
    value: ExpressionId,
    input: uint32,
): ExpressionId {
    let position = link.localAdapters.lookup(id.position, input + 1);
    if (position === null) {
        position = transfer(link, id, operation).position;
        link.localAdapters.insert(id.position, input + 1, position);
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
