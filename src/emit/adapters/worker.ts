// Part 5 §13. One Work type per closed pair. Completion belongs to the executor.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, is, type mut } from "@platform/core";
import { kindVoid } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { runtimeLoop, runtimeWork } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Invoke, receiver, Reference } from "../../tree/expression.js";
import { intrinsicError } from "../../tree/intrinsic.js";
import { copyNever, ElementTrait, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, Handler, Protect, Raise, Return, type Statement, Variable } from "../../tree/statement.js";
import { conventionEnd, Outcome, type Parameter, type Type } from "../../tree/type.js";
import { type ExpressionId, invoke0, invoke1, invoke2, member, method0, method1, method2, reference, take,
    typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { ending } from "../releases/ending.js";
import { add } from "../releases/stepped.js";
import { valueType } from "../types/typing.js";

function field(link: mut<Link>, name: string): ExpressionId {
    const self = link.tree.expressions.add(receiver);
    return member(link.tree, self, name);
}

// An unstarted order still owns both fields. A consuming run takes their place.
function abandoned(link: mut<Link>, input: TypeId, operation: TypeId): Method | null {
    let body = new IdList<Statement>();
    if (link.layout.releasing.requiresPlan(operation)) {
        const action = field(link, "operation");
        const moved = take(link.tree, action);
        const end = ending(link, operation, moved, null);
        add(link, body, end);
    }
    if (link.layout.releasing.requiresPlan(input)) {
        const item = field(link, "input");
        const moved = take(link.tree, item);
        const end = ending(link, input, moved, null);
        add(link, body, end);
    }
    if (body.count() === 0) return null;
    const empty = link.tree.parameters.run(new IdList<Parameter>());
    const block = link.tree.block(body);
    return new Method("__deinit__", conventionEnd, null, new Routine(empty, new Outcome(null, null), block, false, null));
}

function perform(link: mut<Link>, operation: TypeId, loop: ExpressionId | null, result: Id<Type>): Statement {
    const input = field(link, "input");
    const action = field(link, "operation");
    const value = take(link.tree, input);
    const call = loop === null ? method1(link.tree, action, "call", value) : method2(link.tree, action, "call", loop, value);
    const output = link.program.types.resultType(operation);
    let body = new IdList<Statement>();
    if (link.program.types.kind(output).same(kindVoid)) {
        add(link, body, new Evaluate(call, true));
        const none = typeValue(link.tree, result);
        const unit = invoke0(link.tree, none);
        add(link, body, new Return(unit));
    } else add(link, body, new Return(call));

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
    const message = member(link.tree, error, "text");
    const text = method0(link.tree, message, "copy");
    const native = link.tree.expressions.add(intrinsicError);
    const converted = invoke1(link.tree, native, text);
    let catchBody = new IdList<Statement>();
    add(link, catchBody, new Raise(converted));
    const handler = new Handler(failure, link.tree.block(catchBody));
    if (last === null) return new Protect(block, handler, null);
    let protectedCall = new IdList<Statement>();
    add(link, protectedCall, new Protect(block, null, last));
    const guarded = link.tree.block(protectedCall);
    return new Protect(guarded, handler, null);
}

function runMethod(link: mut<Link>, operation: TypeId, result: Id<Type>): Method {
    let body = new IdList<Statement>();
    let loop: ExpressionId | null = null;
    if (link.layout.valueLooped(operation)) {
        const name = link.tree.bindings.add(new Binding("worker_loop"));
        const type = link.runtimeType(runtimeLoop);
        const maker = typeValue(link.tree, type);
        const fresh = invoke0(link.tree, maker);
        add(link, body, new Variable(name, type, fresh));
        loop = reference(link.tree, name);
    }
    const invoke = perform(link, operation, loop, result);
    add(link, body, invoke);
    const empty = link.tree.parameters.run(new IdList<Parameter>());
    const error = link.plain(intrinsicError);
    const block = link.tree.block(body);
    return new Method("run", conventionEnd, null, new Routine(empty, new Outcome(result, error), block, false, null));
}

export function worker(link: mut<Link>, id: ExternalId, inputs: IdList<Expression>): ExpressionId {
    const signature = link.program.external(id).signature;
    const input = link.program.input(link.program.at(signature.inputs, 0)).type;
    const operation = link.program.input(link.program.at(signature.inputs, 1)).type;
    const result = link.program.types.argument(signature.result, 0);
    const payload = valueType(link, input);
    const action = valueType(link, operation);
    const answer = valueType(link, result);
    const associated = new ElementTrait(link.runtime(runtimeWork), answer, "Result");
    const form = new StructForm(false, false, copyNever, null, associated);
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("input", payload)));
    fields.append(link.tree.fields.add(new StructField("operation", action)));
    let methods = new IdList<Method>();
    const run = runMethod(link, operation, answer);
    methods.append(link.tree.methods.add(run));
    const end = abandoned(link, input, operation);
    if (end !== null) methods.append(link.tree.methods.add(end));
    const name = link.tree.bindings.add(new Binding(concat("BlockingWork_", decimal(id.position))));
    const data = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(name, form, data, functions, null));
    const constructor = reference(link.tree, name);
    const first = take(link.tree, inputs.at(0));
    const second = take(link.tree, inputs.at(1));
    return invoke2(link.tree, constructor, first, second);
}

// The bridge and the constructor refer to the same module-local binding.
export function workType(link: mut<Link>, work: ExpressionId): Id<Type> {
    const call = link.tree.expressions.at(work);
    if (!is<Invoke>(call)) throw new Error("Expected a work constructor");
    const callee = link.tree.expressions.at(call.callee);
    if (!is<Reference>(callee)) throw new Error("Expected a concrete work type");
    const binding = callee.binding;
    return link.plain(binding);
}
