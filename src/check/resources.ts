import type { ExpressionPosition } from "./position.js";
import type { Resource } from "../model/core.js";
import type { NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { atomicDomain, ParameterList, TypeList, type Types } from "../types/formation.js";
import { supportsCopy } from "../types/relations.js";
import { inputPosition } from "../types/substitution.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { type Action, EvaluationAction, PayloadSelection, ResourceBuild, type ResourceOperation, ResourceTarget } from "./operations.js";

export function constructResource(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, node: NodeId,
    resource: Resource, reports: mut<Reports>): ResourceBuild | null {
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
    const types = headers.types();
    const inputs = new TypeList();
    const parameters = new ParameterList();
    if (resource.name === "Error") {
        parameters.append(types.primitive("String"), "OwnedArgument");
    } else {
        const argument = syntax.child(target, 1);
        const payload = headers.typeAt(argument);
        if (payload === null || !headers.requirements().value(types, payload, inputPosition, reports, syntax.span(argument))) return null;
        if (resource.name === "Atomic" && !atomicDomain(types.kind(payload))) {
            reports.report(Finding.resource("RESOURCE01", syntax.span(argument), syntax.span(name)));
            return null;
        }
        inputs.append(payload);
        parameters.append(payload, "OwnedArgument");
    }
    const type = types.library(resource.name, inputs);
    builder.decide(name, new EvaluationAction("ResourceName", type));
    builder.decide(target, new EvaluationAction("ResourceConstructor", type));
    const binding = types.bindings.owned;
    return new ResourceBuild(type, resource, types.callable(parameters, type, binding));
}

function payloadValue(syntax: Syntax, types: Types, owner: NodeId, node: NodeId, base: Action, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, position: ExpressionPosition, owned: boolean, reports: mut<Reports>): PayloadSelection | null {
    const guarded = types.kind(base.type) === "Guard";
    const name = syntax.child(node, 1);
    const guard = guarded && base.kind === "LocalRead" ? base.local : null;
    const root = writes.projectionBase(syntax, owner, types, builder.delivered(syntax, syntax.child(node, 0)), base);
    if (guarded && (root === null || guard === null)) {
        reports.report(Finding.resource("LOCK01", syntax.span(node), null));
        return null;
    }
    if (position.destination() && !guarded && !builder.preparation.trial()) {
        reports.report(Finding.member("FIELD06", syntax.span(name), syntax.span(syntax.child(node, 0))));
        return null;
    }
    const storage = types.argument(base.type, 0);
    const place = root === null ? null : writes.places().payload(root, storage);
    const type = place === null || position.write() ? storage : writes.view(place);
    if (!builder.preparation.trial() && owned && !supportsCopy(types, type, "ImplicitlyCopyable", reports, syntax.span(node))) {
        if (!reports.stopped()) reports.report(Finding.mismatch("BODY04", syntax.span(node), syntax.span(name),
            "ImplicitlyCopyable", types.kind(type)));
        return null;
    }
    builder.decide(name, new EvaluationAction("PayloadName", storage));
    return new PayloadSelection(position.destination() ? "PayloadPlace" : owned ? "PayloadCopy" : "PayloadRead", type, storage, place, guard);
}

export function resourceMember(syntax: Syntax, types: mut<Types>, owner: NodeId, node: NodeId, base: Action,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, position: ExpressionPosition,
    owned: boolean, reports: mut<Reports>): ResourceTarget | PayloadSelection | null {
    const name = syntax.child(node, 1);
    const key = syntax.spelling(name);
    const family = types.kind(base.type);
    if (key === "value" && (family === "Guard" || family === "Shared")) {
        return payloadValue(syntax, types, owner, node, base, builder, writes, position, owned, reports);
    }
    const receiver = syntax.child(node, 0);
    const operation: ResourceOperation | null = family === "Shared" && key === "weak" ? "Weaken"
        : family === "Weak" && key === "upgrade" ? "Upgrade"
        : family === "Mutex" && key === "lock" ? "Lock"
        : family === "Atomic" && key === "load" ? "Load"
        : family === "Atomic" && key === "store" ? "Store" : null;
    if (operation === null || !position.callee()) {
        reports.report(operation === null ? Finding.member("FIELD04", syntax.span(name), null) : Finding.unselected(syntax.span(name), null));
        return null;
    }
    const input = types.argument(base.type, 0);
    const parameters = new ParameterList();
    let result: TypeId;
    if (operation === "Load") result = input;
    else if (operation === "Store") {
        parameters.append(input, "ReadArgument");
        result = types.primitive("Void");
    } else {
        const inputs = new TypeList();
        inputs.append(input);
        result = types.library(operation === "Weaken" ? "Weak" : operation === "Lock" ? "Guard" : "Shared", inputs);
        if (operation === "Upgrade") {
            inputs.clear();
            inputs.append(result);
            inputs.append(types.primitive("Absence"));
            const optional = types.union(inputs, reports, syntax.span(node));
            if (optional === null) return null;
            result = optional;
        }
    }
    const binding = types.bindings.owned;
    const signature = types.callable(parameters, result, binding);
    builder.decide(name, new EvaluationAction("OperationName", signature));
    return new ResourceTarget(signature, receiver, operation);
}
