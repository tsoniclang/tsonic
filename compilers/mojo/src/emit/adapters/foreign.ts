import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { boundReceiver } from "@source/external";
import { kindSequence, numeric } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeAnswers, runtimeFromnative } from "../../runtime/catalog.js";
import { ArchiveLink, convertInt, convertNothing, convertUInt, RuntimeLink } from "../../selection/links.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Invoke, Member, Specialize } from "../../tree/expression.js";
import { intrinsicInt, intrinsicStringSpan, intrinsicUInt } from "../../tree/intrinsic.js";
import { Handler, Protect, Raise, type Statement } from "../../tree/statement.js";
import { nativeCount, numberKind } from "../../layout/shape.js";
import { CountName, type Type } from "../../tree/type.js";
import { runtimeCall2, runtimeCalls } from "./apply.js";
import {
    type ExpressionId,
    integer,
    invoke,
    invoke1,
    invoke2,
    method0,
    reference,
    take,
    typeValue,
} from "../frame/expression.js";
import { heldRead, holding, literal } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { borrowsExecutor } from "../types/callbacks.js";
import { valueType } from "../types/typing.js";

import { callerExecutor } from "./driver.js";
import { receiverEntry } from "./entry.js";
import { boundedWorker } from "./worker.js";
import { archiveCall } from "./archive.js";
import { runtimeExpression } from "./runtime.js";

// `Int(value)`, or the value itself.
export function converted(link: mut<Link>, conversion: uint32, value: ExpressionId, type: TypeId): ExpressionId {
    if (conversion === convertNothing) {
        // A literal has a type of its own in Mojo, with which another overload could fit.
        if (!literal(link.tree, value) || numeric(link.program.types.kind(type)) === null) {
            return value;
        }
        const own = valueType(link, type);
        return ofType(link, own, value);
    }
    const name =
        conversion === convertInt ? intrinsicInt : conversion === convertUInt ? intrinsicUInt : intrinsicStringSpan;
    const wanted = link.plain(name);
    return ofType(link, wanted, value);
}

function ofType(link: mut<Link>, type: Id<Type>, value: ExpressionId): ExpressionId {
    const callee = typeValue(link.tree, type);
    return invoke1(link.tree, callee, value);
}

export function nativeCallee(link: mut<Link>, id: ExternalId, object: ExpressionId | null): ExpressionId {
    const row = link.names.functions.at(id);
    if (row.name === "__init__" && row.owner !== null) {
        const result = link.program.external(id).signature.result;
        const type = valueType(link, result);
        return typeValue(link.tree, type);
    }
    const owner = row.owner;
    let parameters = new IdList<Type>();
    for (let i: uint32 = 0; ; i += 1) {
        const parameter = link.names.functions.parameter(id, i);
        if (parameter === null) {
            break;
        }
        const type = parameter.type;
        if (parameter.dtype) {
            const domain = numeric(link.program.types.kind(type));
            if (domain === null) {
                throw new Error("Expected a numeric DType parameter");
            }
            parameters.append(link.plain(numberKind(domain)));
            continue;
        }
        const count = nativeCount(link.program, type);
        parameters.append(count === null ? valueType(link, type) : link.plain(new CountName(count)));
    }
    const types = parameters.count() === 0 ? null : link.tree.types.run(parameters);
    if (object !== null) {
        return link.tree.expressions.add(new Member(object, row.name, types));
    }
    const binding = link.library(row.module, owner ?? row.name);
    if (owner === null && types !== null) {
        return link.tree.expressions.add(new Specialize(binding, types));
    }
    const callee = reference(link.tree, binding);
    return owner === null ? callee : link.tree.expressions.add(new Member(callee, row.name, types));
}

// A native operation and its synchronous inputs have independent executor demands.
function calling(
    link: mut<Link>,
    caller: ExpressionId | null,
    loop: ExpressionId | null,
    id: ExternalId,
    given: IdList<Expression>,
): ExpressionId {
    const row = link.names.functions.at(id);
    let inputs = new IdList<Expression>();
    let object: ExpressionId | null = null;
    for (let position: uint32 = 0; position < given.count(); position += 1) {
        const value = given.at(position);
        const signature = link.program.external(id).signature;
        if (position === 0 && signature.receiver) {
            object = value;
            continue;
        }
        const input = link.program.input(link.program.at(signature.inputs, position));
        const type = input.type;
        const rule = link.program.external(id).rules.input(position);
        const executor = rule.executor;
        if (executor !== null) {
            // Fresh jobs already include launch. An entry receives the executor
            // from its native receiver at invocation, never from this call.
            if (executor.fresh) {
                inputs.append(boundedWorker(link, id, type, value, position));
            } else {
                inputs.append(receiverEntry(link, id, type, value, position));
            }
            continue;
        }
        const grant = rule.bound;
        if (grant !== null && grant.same(boundReceiver)) {
            inputs.append(boundedWorker(link, id, type, value, position));
            continue;
        }
        const conversion = link.names.functions.conversion(row, position);
        const edge = link.names.functions.wrapper(id, position);
        if (edge === null) {
            inputs.append(converted(link, conversion, value, type));
        } else {
            const binding = link.common(edge);
            const wrap = reference(link.tree, binding);
            if (borrowsExecutor(link, type, input.content.owned())) {
                if (caller === null) {
                    throw new Error("A synchronous callback needs its caller's executor");
                }
                const loan = holding(link, caller, heldRead);
                inputs.append(invoke2(link.tree, wrap, value, loan));
            } else {
                inputs.append(invoke1(link.tree, wrap, value));
            }
        }
    }
    const signature = link.program.external(id).signature;
    if (loop !== null) {
        inputs.append(loop);
    }
    const callee = nativeCallee(link, id, object);
    if (signature.content.owned()) {
        return invoke(link.tree, callee, inputs);
    }
    const run = link.tree.expressions.run(inputs);
    return link.tree.expressions.add(new Invoke(callee, run, true));
}

// The call, with its result as the program has it: a task for a result that comes later, `Int64(…)` for an `Int`. `place` is where
// it stands in the source.
// The closed effect alone selects the trailing executor input.
export function foreignCall(
    link: mut<Link>,
    caller: ExpressionId | null,
    id: ExternalId,
    given: IdList<Expression>,
    place: ExpressionId,
): ExpressionId {
    const loop = callerExecutor(link.program.external(id).rules.effects.needsExecutor, caller);
    const binding = link.names.functions.binding(id);
    if (is<ArchiveLink>(binding)) {
        return archiveCall(link, id, binding.symbol, given);
    }
    if (is<RuntimeLink>(binding)) {
        return runtimeExpression(link, id, binding.role, given);
    }
    const value = calling(link, caller, loop, id, given);
    const number = link.names.frames.answer(id);
    if (number !== null && loop !== null) {
        // answers(7, sleep(ms, loop), loop, "src/main.ts:3:5")
        let parts = new IdList<Expression>();
        parts.append(integer(link.tree, number));
        parts.append(value);
        parts.append(loop);
        parts.append(place);
        return runtimeCalls(link, runtimeAnswers, parts);
    }
    const row = link.names.functions.at(id);
    const signature = link.program.external(id).signature;
    if (link.program.types.kind(signature.result).same(kindSequence)) {
        const at = method0(link.tree, value, "leave");
        const sequence = valueType(link, signature.result);
        return ofType(link, sequence, at);
    }
    if (link.names.functions.conversion(row, signature.inputs.count) === convertNothing) {
        return value;
    }
    const own = valueType(link, signature.result);
    return ofType(link, own, value);
}

// try: body, except error: raise fromnative(error^, "src/main.ts:3:5")
export function caught(link: mut<Link>, body: IdList<Statement>, place: ExpressionId): Statement {
    const error = link.tree.bindings.add(new Binding("error"));
    const given = reference(link.tree, error);
    const moved = take(link.tree, given);
    const failure = runtimeCall2(link, runtimeFromnative, moved, place);
    let rest = new IdList<Statement>();
    rest.append(link.tree.addStatement(new Raise(failure)));
    const handled = link.tree.block(rest);
    const block = link.tree.block(body);
    return new Protect(block, new Handler(error, handled), null);
}
