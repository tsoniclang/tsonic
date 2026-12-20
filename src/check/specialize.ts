import type { Bindings } from "../binding/scopes.js";
import { DeclarationId, NodeId, type TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { findClaim } from "../signatures/contracts.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { TypeList } from "../types/formation.js";
import { partition } from "../types/patterns.js";
import type { BodyBuilder } from "./contexts.js";
import { Destination, type Instance } from "./instances.js";
import { type Action, selectedSignature } from "./operations.js";

function request(headers: Headers, builder: mut<BodyBuilder>, declaration: DeclarationId, receiver: TypeId,
    signature: TypeId, reports: mut<Reports>, site: Span): Destination | null {
    const types = headers.types();
    const instances = builder.instances;
    const known = instances.find(declaration, receiver);
    if (known !== null) {
        if (known.signature.index() !== signature.index()) throw new Error("Crossed instance signature");
        return new Destination(declaration, known);
    }
    if (!reports.admitInstance(site)) return null;
    const count = types.argumentCount(receiver);
    if (!reports.admitWork("specialization", count, site)) return null;
    const inputs = new TypeList();
    for (let index: uint32 = 0; index < count; index += 1) inputs.append(types.argument(receiver, index));
    const environment = builder.substitutions.bind(types, types.nominalOwner(receiver), inputs, reports, site);
    if (environment === null) return null;
    const instance = instances.register(declaration, receiver, signature, types.resultType(signature), environment, site);
    return new Destination(declaration, instance);
}

function implementation(headers: Headers, builder: mut<BodyBuilder>, caller: Instance, bound: NodeId,
    requirement: DeclarationId, receiver: TypeId, reports: mut<Reports>, site: Span): DeclarationId | null {
    const types = headers.types();
    const template = headers.declaredType(types.nominalOwner(receiver));
    const claims = headers.conformance.contracts;
    const offered = findClaim(types, builder.substitutions, claims, template, receiver, claims.atHead(bound),
        caller.environment, reports, site);
    if (offered === null) return null;
    const chosen = headers.implementation(offered.head, requirement);
    if (chosen === null) throw new Error("Unresolved requirement");
    return new DeclarationId(chosen);
}

function link(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, caller: mut<Instance> | null, node: NodeId,
    action: Action, reports: mut<Reports>): boolean {
    const method = action.kind === "MethodCall" ? action.target : null;
    const selected = action.kind === "Construct" ? action.initializer?.declaration : method?.declaration;
    if (selected === undefined || ((method === null || method.bound === null) && !syntax.isTemplate(selected.index()))) return true;
    const site = syntax.span(node);
    if (!reports.admitWork("specialization", 1, site)) return false;
    const template = method === null ? action.type : builder.action(method.base)?.type;
    const signature = selectedSignature(action);
    if (template === undefined || signature === null) throw new Error("No instance target");
    const types = headers.types();
    if (caller !== null && !caller.prepare(types, builder.substitutions, template, reports, site)) return false;
    const receiver = caller === null ? template : caller.type(types, template);
    const expected = caller === null ? signature : caller.type(types, signature);
    let declaration = selected;
    if (method !== null && method.bound !== null) {
        if (caller === null) throw new Error("Requirement outside a template");
        const actual = implementation(headers, builder, caller, method.bound, selected, receiver, reports, site);
        if (actual === null) return false;
        declaration = actual;
    }
    if (types.open(receiver) || types.open(expected)) throw new Error("Unresolved demand");
    let target: Destination | null;
    if (syntax.isTemplate(declaration.index())) {
        target = request(headers, builder, declaration, receiver, expected, reports, site);
        if (target === null) return false;
    } else {
        if (headers.callableType(declaration).index() !== expected.index()) throw new Error("Crossed implementation");
        target = new Destination(declaration, null);
    }
    builder.instances.retain(caller, node, target);
    if (method !== null) {
        const member = syntax.ungroup(syntax.child(node, 0));
        builder.instances.retain(caller, member, target);
        builder.instances.retain(caller, syntax.child(member, 1), target);
    }
    return true;
}

function expand(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    instance: mut<Instance>, reports: mut<Reports>): boolean {
    const declaration = instance.declaration;
    const definition = bindings.definition(declaration);
    const end = bindings.extent(declaration);
    if (!reports.admitWork("specialization", end - definition.index(), instance.site)) return false;
    const types = headers.types();
    const substitutions = builder.substitutions;
    for (let index = definition.index(); index < end; index += 1) {
        const node = new NodeId(index);
        const site = syntax.span(node);
        const action = builder.action(node);
        const type = action?.type ?? headers.typeAt(node);
        if (type !== null && !instance.prepare(types, substitutions, type, reports, site)) return false;
        if (action === null) continue;
        const signature = selectedSignature(action);
        if (signature !== null && !instance.prepare(types, substitutions, signature, reports, site)) return false;
        switch (action.kind) {
            case "LocalRead": case "LocalCopy": case "LocalPlace":
            case "ParameterRead": case "ParameterCopy": case "ParameterPlace":
                if (!instance.prepare(types, substitutions, action.storage, reports, site)) return false;
                break;
            case "Coalesce":
                if (!instance.prepare(types, substitutions, action.present, reports, site)) return false;
                break;
            case "TypeTest": {
                if (!instance.prepare(types, substitutions, action.target.pattern, reports, site)) return false;
                const subject = types.parameterType(instance.type(types, action.target.type), 0);
                const result = partition(types, subject, instance.type(types, action.target.pattern), reports, site);
                if (result === null) return false;
                instance.recordTest(node, result);
                break;
            }
            case "Construct": case "MethodCall":
                if (!link(syntax, headers, builder, instance, node, action, reports)) return false;
                break;
        }
    }
    if (instance.type(types, headers.callableType(declaration)).index() !== instance.signature.index()) {
        throw new Error("Inconsistent instance signature");
    }
    return true;
}

export function specialize(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    reports: mut<Reports>): boolean {
    for (let position: uint32 = 0; position < builder.roots.count(); position += 1) {
        const node = builder.roots.at(position);
        const action = builder.action(node);
        if (action === null) throw new Error("Missing root invocation");
        if (!link(syntax, headers, builder, null, node, action, reports)) return false;
    }
    const instances = builder.instances;
    for (let position: uint32 = 0; position < instances.count(); position += 1) {
        if (!expand(syntax, bindings, headers, builder, instances.request(position), reports)) return false;
    }
    return instances.seal(reports);
}
