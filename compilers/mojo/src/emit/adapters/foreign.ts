import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId, InstanceId, InstanceKey } from "@core/storage/key";
import { Error, is, move } from "@platform/core";
import type { mut, uint32 } from "@platform/core";
import { boundReceiver } from "@source/external";
import { kindSequence, numeric } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { archiveCall } from "./archive.js";
import { callerExecutor } from "./driver.js";
import { receiverEntry } from "./entry.js";
import { runtimeExpression } from "./runtime.js";
import { boundedWorker } from "./worker.js";
import { invoke, invoke1, invoke2, method0, reference, typeValue } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { heldRead, holding } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import { holdsExecutor } from "../types/callbacks.js";
import { declaredType, valueType } from "../types/typing.js";
import { nativeCount, numberKind } from "../../layout/shape.js";
import {
    ArchiveLink,
    convertInt,
    convertNothing,
    convertTransfer,
    convertUInt,
    type NativeParameter,
    RuntimeLink,
} from "../../selection/links.js";
import { Invoke, Member, Specialize } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicInt, intrinsicStringSpan, intrinsicUInt } from "../../tree/intrinsic.js";
import { CountName } from "../../tree/type.js";
import type { Type } from "../../tree/type.js";

// `Int(value)`, or the value itself.
export function converted(link: mut<Link>, conversion: uint32, value: ExpressionId, type: TypeId): ExpressionId {
    if (conversion === convertNothing) {
        // A literal has a type of its own in Mojo, with which another overload could fit.
        if (!link.tree.form(value).literal || numeric(link.program.types.kind(type)) === null) {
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

// The argument as the body with the call writes it: load[Self.T]
function writtenArgument(
    link: mut<Link>,
    id: ExternalId,
    source: InstanceKey | null,
    parameter: NativeParameter,
): Id<Type> {
    const formal = parameter.formal;
    if (source === null || formal === null) {
        return valueType(link, parameter.type);
    }
    const parent = link.program.external(id).declaringClass;
    const owner = source.owner;
    const open =
        parent === null || !parent.same(formal.declaration)
            ? link.program.types.argument(source.actuals, formal.position)
            : owner === null
              ? null
              : link.program.types.argument(owner, formal.position);
    return declaredType(link, open, parameter.type);
}

// `source` is the call as its declaration writes it. Null in a body without parameters.
export function nativeCallee(
    link: mut<Link>,
    id: ExternalId,
    source: InstanceKey | null,
    object: ExpressionId | null,
): ExpressionId {
    const row = link.names.functions.at(id);
    if (row.name === "__init__" && row.owner !== null) {
        const result = link.program.external(id).signature.result;
        const type = declaredType(link, source === null ? null : source.owner, result);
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
        parameters.append(
            count === null ? writtenArgument(link, id, source, parameter) : link.plain(new CountName(count)),
        );
    }
    const types = parameters.count() === 0 ? null : link.tree.types.run(parameters);
    if (object !== null) {
        return link.tree.addExpression(new Member(object, row.name, types));
    }
    const origin = link.program.external(id).origin;
    const binding = owner === null ? link.namedLibrary(row.module, row.name, origin) : link.library(row.module, owner);
    if (owner === null && types !== null) {
        return link.tree.addExpression(new Specialize(binding, types));
    }
    const callee = reference(link.tree, binding);
    return owner === null ? callee : link.tree.addExpression(new Member(callee, row.name, types));
}

// A native operation and its synchronous inputs have independent executor demands.
function nativeInputs(
    link: mut<Link>,
    caller: ExpressionId | null,
    id: ExternalId,
    given: IdList<Expression>,
    scopedWorker: InstanceId | null,
): IdList<Expression> {
    const row = link.names.functions.at(id);
    const signature = link.program.external(id).signature;
    let inputs = new IdList<Expression>();
    for (let position: uint32 = signature.receiver ? 1 : 0; position < given.count(); position += 1) {
        const value = given.at(position);
        const input = link.program.input(link.program.at(signature.inputs, position));
        const type = input.type;
        const rule = link.program.external(id).rules.input(position);
        const executor = rule.executor;
        if (executor !== null) {
            // Fresh jobs already include launch. An entry receives the executor
            // from its native receiver at invocation, never from this call.
            if (executor.fresh) {
                inputs.append(boundedWorker(link, id, value, position, null));
            } else {
                inputs.append(receiverEntry(link, id, type, value, position));
            }
            continue;
        }
        const grant = rule.bound;
        const conversion = link.names.functions.conversion(row, position);
        if ((grant !== null && grant.same(boundReceiver)) || conversion === convertTransfer) {
            inputs.append(boundedWorker(link, id, value, position, scopedWorker));
            continue;
        }
        const edge = link.names.functions.wrapper(id, position);
        if (edge === null) {
            inputs.append(converted(link, conversion, value, type));
        } else {
            const binding = link.companion(type, edge);
            const wrap = reference(link.tree, binding);
            const owned = input.content.owned();
            if (holdsExecutor(link, type, owned)) {
                if (caller === null) {
                    throw new Error("A function input needs the executor of its caller");
                }
                const given = owned ? method0(link.tree, caller, "retained") : holding(link, caller, heldRead);
                inputs.append(invoke2(link.tree, wrap, value, given));
            } else {
                inputs.append(invoke1(link.tree, wrap, value));
            }
        }
    }
    return move(inputs);
}

function invocation(
    link: mut<Link>,
    id: ExternalId,
    source: InstanceKey | null,
    object: ExpressionId | null,
    inputs: IdList<Expression>,
): ExpressionId {
    const signature = link.program.external(id).signature;
    const callee = nativeCallee(link, id, source, object);
    if (signature.content.owned()) {
        return invoke(link.tree, callee, inputs);
    }
    const run = link.tree.expressions.run(inputs);
    return link.tree.addExpression(new Invoke(callee, run, true));
}

export class ForeignSite {
    readonly source: InstanceKey | null;
    readonly worker: InstanceId | null;

    constructor(source: InstanceKey | null, worker: InstanceId | null) {
        this.source = source;
        this.worker = worker;
    }
}

// The closed effect alone selects the trailing executor input.
export function foreignCall(
    link: mut<Link>,
    caller: ExpressionId | null,
    id: ExternalId,
    given: IdList<Expression>,
    site: ForeignSite | null,
): ExpressionId {
    const loop = callerExecutor(link.program.external(id).rules.effects.needsExecutor, caller);
    const binding = link.names.functions.binding(id);
    if (is<ArchiveLink>(binding)) {
        return archiveCall(link, id, binding.symbol, given);
    }
    if (is<RuntimeLink>(binding)) {
        return runtimeExpression(link, id, binding.role, given, loop);
    }
    let inputs = nativeInputs(link, caller, id, given, site === null ? null : site.worker);
    if (loop !== null) {
        inputs.append(loop);
    }
    const row = link.names.functions.at(id);
    const signature = link.program.external(id).signature;
    const object = signature.receiver ? given.at(0) : null;
    const value = invocation(link, id, site === null ? null : site.source, object, inputs);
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
