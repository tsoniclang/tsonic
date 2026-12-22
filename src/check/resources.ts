import { actLocalRead, actPayloadCopy, actPayloadPlace, actPayloadRead, actResourceConstructor, actResourceName } from "./action-kinds.js";
import type { ExpressionPosition } from "./position.js";
import { implicitCopy, type CoreDeclaration } from "../model/core.js";
import type { NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { ownedPassing, readPassing, atomicDomain, ParameterList, TypeList, type Types } from "../types/formation.js";
import { supportsCopy } from "../types/relations.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { type Action, evaluation, type ResourceOperation, resourceWeaken, resourceUpgrade, resourceLock, resourceLoad, resourceStore, ResourceTarget } from "./operations.js";

export function constructResource(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, node: NodeId,
    resource: CoreDeclaration, reports: mut<Reports>): Action | null {
    const target = syntax.child(node, 0);
    const name = syntax.child(target, 0);
    const supplied = syntax.childCount(target) - 1;
    if (resource.arity() !== supplied) {
        reports.report(Finding.arity(syntax.span(target), null, resource.arity(), supplied));
        return null;
    }
    if (syntax.argumentCount(node) !== 1) {
        reports.report(Finding.callArity(syntax.span(node), syntax.span(target), 1, syntax.argumentCount(node)));
        return null;
    }
    let inputs = new TypeList();
    let parameters = new ParameterList();
    if (resource.name === "Error") {
        parameters.append(headers.editTypes().primitive("String"), ownedPassing);
    } else {
        const argument = syntax.child(target, 1);
        const payload = headers.typeAt(argument);
        if (payload === null || !headers.requireInput(payload, reports, syntax.span(argument))) return null;
        if (resource.name === "Atomic" && !atomicDomain(headers.types().kind(payload))) {
            reports.report(Finding.resource("RESOURCE01", syntax.span(argument), syntax.span(name)));
            return null;
        }
        inputs.append(payload);
        parameters.append(payload, ownedPassing);
    }
    const type = headers.editTypes().library(resource.library(), inputs);
    builder.decide(name, evaluation(actResourceName, type));
    builder.decide(target, evaluation(actResourceConstructor, type));
    const binding = headers.types().ownedBinding();
    return builder.ops.addResourceBuild(type, resource, headers.editTypes().callable(parameters, type, binding));
}

function payloadValue(builder: mut<BodyBuilder>, syntax: Syntax, types: Types, owner: NodeId, node: NodeId, base: Action, subject: NodeId, trial: boolean,
    writes: mut<Initialization>, position: ExpressionPosition, owned: boolean, reports: mut<Reports>): Action | null {
    const guarded = types.kind(base.type) === "Guard";
    const name = syntax.child(node, 1);
    const guard = guarded && base.kind.same(actLocalRead) ? builder.ops.local.get(base).local : null;
    const root = writes.projectionBase(builder.ops, syntax, owner, types, subject, base);
    if (guarded && (root === null || guard === null)) {
        reports.report(Finding.resource("LOCK01", syntax.span(node), null));
        return null;
    }
    if (position.destination() && !guarded && !trial) {
        reports.report(Finding.member("FIELD06", syntax.span(name), syntax.span(syntax.child(node, 0))));
        return null;
    }
    const storage = types.argument(base.type, 0);
    const place = root === null ? null : writes.places().payload(root, storage);
    const type = place === null || position.write() ? storage : writes.view(place);
    if (!trial && owned && !supportsCopy(types, type, implicitCopy, reports, syntax.span(node))) {
        if (!reports.stopped()) reports.report(Finding.mismatch("BODY04", syntax.span(node), syntax.span(name),
            "ImplicitlyCopyable", types.kind(type)));
        return null;
    }
    return builder.ops.addPayloadSelection(position.destination() ? actPayloadPlace : owned ? actPayloadCopy : actPayloadRead, type, storage, place, guard);
}

export function resourceMember(builder: mut<BodyBuilder>, syntax: Syntax, types: mut<Types>, owner: NodeId, node: NodeId, base: Action,
    subject: NodeId, trial: boolean, writes: mut<Initialization>, position: ExpressionPosition,
    owned: boolean, reports: mut<Reports>): Action | null {
    const name = syntax.child(node, 1);
    const key = syntax.spelling(name);
    const family = types.kind(base.type);
    if (key === "value" && (family === "Guard" || family === "Shared")) {
        return payloadValue(builder, syntax, types, owner, node, base, subject, trial, writes, position, owned, reports);
    }
    const receiver = syntax.child(node, 0);
    const operation: ResourceOperation | null = family === "Shared" && key === "weak" ? resourceWeaken
        : family === "Weak" && key === "upgrade" ? resourceUpgrade
        : family === "Mutex" && key === "lock" ? resourceLock
        : family === "Atomic" && key === "load" ? resourceLoad
        : family === "Atomic" && key === "store" ? resourceStore : null;
    if (operation === null || !position.callee()) {
        reports.report(operation === null ? Finding.member("FIELD04", syntax.span(name), null) : Finding.unselected(syntax.span(name), null));
        return null;
    }
    const input = types.argument(base.type, 0);
    let parameters = new ParameterList();
    let result: TypeId;
    if (operation.same(resourceLoad)) result = input;
    else if (operation.same(resourceStore)) {
        parameters.append(input, readPassing);
        result = types.primitive("Void");
    } else {
        let inputs = new TypeList();
        inputs.append(input);
        result = types.library(operation.same(resourceWeaken) ? "Weak" : operation.same(resourceLock) ? "Guard" : "Shared", inputs);
        if (operation.same(resourceUpgrade)) {
            inputs.clear();
            inputs.append(result);
            inputs.append(types.primitive("Absence"));
            const optional = types.union(inputs, reports, syntax.span(node));
            if (optional === null) return null;
            result = optional;
        }
    }
    const binding = types.ownedBinding();
    const signature = types.callable(parameters, result, binding);
    return builder.ops.addResourceTarget(new ResourceTarget(signature, receiver, operation));
}
