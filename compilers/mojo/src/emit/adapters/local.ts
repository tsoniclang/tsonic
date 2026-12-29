import { startBackground } from "./background.js";
import { nativeTask } from "./publication.js";
import { delivery, worker } from "./worker.js";
import { subscribe } from "./subscription.js";
// Lowering §22.2. Typed platform routines for closed runtime operations.
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, type mut, type uint32 } from "@platform/core";
import { kindVoid } from "@types/domains/domains";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure, runtimeMakefailure, runtimeStartthread } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Specialize } from "../../tree/expression.js";
import { intrinsicError, intrinsicInt, intrinsicStaticString, intrinsicString } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { IntegerLiteral } from "../../tree/literal.js";
import { operatorEqual, operatorFloorDivide, operatorGreater, operatorOr } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Assign, Evaluate, If, Raise, Return, type Statement } from "../../tree/statement.js";
import { conventionRead, Outcome, Parameter, type Type } from "../../tree/type.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke1,
    invoke3,
    member,
    method0,
    method1,
    named,
    reference,
    take,
    text,
    truth,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { inputForm, loopParameter, valueType } from "../types/typing.js";
import { runtimeCall2 } from "./apply.js";

function specialized(link: mut<Link>, module: string, name: string, element: Id<Type>): ExpressionId {
    let types = new IdList<Type>();
    types.append(element);
    const run = link.tree.types.run(types);
    const operation = link.library(module, name);
    return link.tree.expressions.add(new Specialize(operation, run));
}

function pointer(
    link: mut<Link>,
    id: ExternalId,
    role: string,
    inputs: IdList<Expression>,
    body: mut<IdList<Statement>>,
): void {
    const signature = link.program.external(id).signature;
    const allocate = role === "pointer.heapAllocate";
    const address = allocate ? signature.result : link.program.input(link.program.at(signature.inputs, 0)).type;
    const payload = link.program.types.argument(address, 0);
    const element = valueType(link, payload);
    const size = specialized(link, "std.sys", "size_of", element);
    const stride = invoke0(link.tree, size);
    const width = link.plain(intrinsicInt);
    const cast = typeValue(link.tree, width);
    const count = invoke1(link.tree, cast, inputs.at(signature.inputs.count - 1));
    const zero = integer(link.tree, 0);
    const empty = binary(link.tree, operatorEqual, count, zero);
    const unit = binary(link.tree, operatorEqual, stride, zero);
    const skip = binary(link.tree, operatorOr, empty, unit);
    let none = new IdList<Statement>();
    if (allocate) {
        // A-2327. The caller has zero bytes and cannot read or write the sentinel.
        const type = valueType(link, address);
        const target = typeValue(link.tree, type);
        const sentinel = method0(link.tree, target, "unsafe_dangling");
        none.append(link.tree.addStatement(new Return(sentinel)));
    } else {
        none.append(link.tree.addStatement(new Return(null)));
    }
    const first = link.tree.block(none);
    body.append(link.tree.addStatement(new If(skip, first, null)));
    if (allocate) {
        const max = link.tree.expressions.add(new IntegerLiteral(0x7fff_ffff, 0xffff_ffff, false));
        // Divide by the positive count so even a statically zero stride has a valid expression.
        const capacity = binary(link.tree, operatorFloorDivide, max, count);
        const overflow = binary(link.tree, operatorGreater, stride, capacity);
        let failure = new IdList<Statement>();
        const message = text(link.tree, "Allocation is too large");
        const error = runtimeCall2(link, runtimeMakefailure, message, inputs.at(1));
        failure.append(link.tree.addStatement(new Raise(error)));
        const rejected = link.tree.block(failure);
        body.append(link.tree.addStatement(new If(overflow, rejected, null)));
        // A-2327. Both factors are positive and the product fits a signed native Int.
        const alloc = specialized(link, "std.memory.alloc", "unsafe_alloc", element);
        const value = invoke1(link.tree, alloc, count);
        body.append(link.tree.addStatement(new Return(value)));
    } else if (role === "pointer.freeBlock") {
        // A-2327. The caller supplies the same allocation and count exactly once.
        const release = method0(link.tree, inputs.at(0), "unsafe_free");
        body.append(link.tree.addStatement(new Evaluate(release, true)));
    } else {
        // A-2327. The caller supplies two live disjoint prefixes of this element count.
        const name = link.library("std.memory", "unsafe_memcpy");
        const copy = reference(link.tree, name);
        const dest = named(link.tree, "dest", inputs.at(0));
        const source = named(link.tree, "src", inputs.at(1));
        const amount = named(link.tree, "count", count);
        const value = invoke3(link.tree, copy, dest, source, amount);
        body.append(link.tree.addStatement(new Evaluate(value, true)));
    }
}

function needsPlace(role: string): boolean {
    return (
        role === "pointer.heapAllocate" ||
        role === "task.suspend" ||
        role === "task.spawn" ||
        role === "thread.spawn" ||
        role === "thread.join"
    );
}

function adapter(link: mut<Link>, id: ExternalId, role: string): Id<Binding> {
    const signature = link.program.external(id).signature;
    let parameters = new IdList<Parameter>();
    let names = new IdList<Expression>();
    const loop = link.names.functions.needs(id).looped ? loopParameter(link, parameters) : null;
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = link.program.input(link.program.at(signature.inputs, i));
        const form = inputForm(link, input.type, input.content);
        const name = link.tree.bindings.add(new Binding(concat("argument", decimal(i))));
        parameters.append(link.tree.parameters.add(new Parameter(form.convention, name, form.type)));
        names.append(reference(link.tree, name));
    }
    const fails = needsPlace(role) || role === "task.background";
    if (needsPlace(role)) {
        const place = link.tree.bindings.add(new Binding("place"));
        const location = link.plain(intrinsicStaticString);
        parameters.append(link.tree.parameters.add(new Parameter(conventionRead, place, location)));
        names.append(reference(link.tree, place));
    }
    let body = new IdList<Statement>();
    if (role === "failure.claim") {
        // §24.6. The caller owns this report through the whole update.
        const marked = member(link.tree, names.at(0), "offered");
        let already = new IdList<Statement>();
        const no = truth(link.tree, false);
        already.append(link.tree.addStatement(new Return(no)));
        const stop = link.tree.block(already);
        body.append(link.tree.addStatement(new If(marked, stop, null)));
        const yes = truth(link.tree, true);
        body.append(link.tree.addStatement(new Assign(marked, yes)));
        body.append(link.tree.addStatement(new Return(yes)));
    } else if (role === "thread.spawn") {
        const work = worker(link, id, names);
        const thread = runtimeCall2(link, runtimeStartthread, work, names.at(signature.inputs.count));
        body.append(link.tree.addStatement(new Return(thread)));
    } else if (role === "thread.join") {
        const owner = take(link.tree, names.at(0));
        const answer = method1(link.tree, owner, "join", names.at(signature.inputs.count));
        const result = delivery(link, signature.result, answer);
        if (link.program.types.kind(signature.result).same(kindVoid)) {
            body.append(link.tree.addStatement(new Evaluate(result, false)));
        } else {
            body.append(link.tree.addStatement(new Return(result)));
        }
    } else if (role === "task.spawn" && loop !== null) {
        const work = worker(link, id, names);
        const task = nativeTask(link, loop, signature.result, work, names.at(signature.inputs.count));
        body.append(link.tree.addStatement(new Return(task)));
    } else if (role === "task.background" && loop !== null) {
        const moved = take(link.tree, names.at(0));
        const stop = startBackground(link, loop, moved, signature.result);
        body.append(link.tree.addStatement(new Return(stop)));
    } else if (role === "task.suspend" && loop !== null) {
        subscribe(link, loop, names, names.at(signature.inputs.count), body);
    } else {
        pointer(link, id, role, names, body);
    }
    const result = link.program.types.kind(signature.result).same(kindVoid) ? null : valueType(link, signature.result);
    const error = fails ? link.runtimeType(runtimeFailure) : null;
    const statements = link.tree.block(body);
    const form = link.tree.parameters.run(parameters);
    const name = link.tree.bindings.add(new Binding(concat("platform_call_", decimal(id.position))));
    link.item(new FunctionItem(name, new Routine(form, new Outcome(result, error), statements, false, null)));
    return name;
}

export function localCall(
    link: mut<Link>,
    loop: ExpressionId | null,
    id: ExternalId,
    role: string,
    given: IdList<Expression>,
    place: ExpressionId,
): ExpressionId {
    if (role === "loop.idle") {
        const idle = link.names.idle;
        if (idle === null || loop === null) {
            throw new Error("A selected idle call needs its broker and executor");
        }
        const name = link.instance(idle);
        const target = reference(link.tree, name);
        return link.layout.looped(link.layout.bodies.instance(idle))
            ? invoke1(link.tree, target, loop)
            : invoke0(link.tree, target);
    }
    if (role === "diagnostics.stack") {
        const error = link.tree.expressions.add(intrinsicError);
        const message = text(link.tree, "");
        const current = invoke1(link.tree, error, message);
        const stack = method0(link.tree, current, "get_stack_trace");
        const value = link.tree.expressions.add(intrinsicString);
        const empty = invoke0(link.tree, value);
        return method1(link.tree, stack, "or_else", empty);
    }
    let position = link.localAdapters.lookup(id.position, 0);
    if (position === null) {
        const inside = link.inside;
        link.inside = false;
        position = adapter(link, id, role).position;
        link.inside = inside;
        link.localAdapters.insert(id.position, 0, position);
    }
    const callee = reference(link.tree, new Id<Binding>(position));
    let inputs = new IdList<Expression>();
    if (link.names.functions.needs(id).looped) {
        if (loop === null) {
            throw new Error("Missing loop for a platform operation");
        }
        inputs.append(loop);
    }
    for (let i: uint32 = 0; i < given.count(); i += 1) {
        inputs.append(given.at(i));
    }
    if (needsPlace(role)) {
        inputs.append(place);
    }
    return invoke(link.tree, callee, inputs);
}
