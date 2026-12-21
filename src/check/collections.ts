import type { Collection } from "../model/core.js";
import type { NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { numeric, ParameterList, TypeList, type Types } from "../types/formation.js";
import { accepts } from "../types/relations.js";
import { inputPosition } from "../types/substitution.js";
import type { BodyBuilder } from "./contexts.js";
import type { PendingOperands } from "./literals.js";
import { ArrayBuild, CollectionHead, EvaluationAction, FinFrom } from "./operations.js";

export function checkArrayShape(types: Types, extent: TypeId, required: uint32 | null, site: Span,
    origin: Span, reports: mut<Reports>): boolean {
    if (required === null) return true;
    const size = types.size(extent);
    if (size === null || required === size) return true;
    reports.report(Finding.callArity(site, origin, size, required));
    return false;
}

export function arrayTarget(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, node: NodeId,
    collection: Collection, reports: mut<Reports>): ArrayBuild | null {
    const target = syntax.child(node, 0);
    const name = syntax.child(target, 0);
    const supplied = syntax.childCount(target) - 1;
    if (supplied !== collection.arity()) {
        reports.report(Finding.arity(syntax.span(target), null, collection.arity(), supplied));
        return null;
    }
    if (!reports.admitWork("substitution", supplied, syntax.span(target))) return null;
    const types = headers.types();
    const first = syntax.child(target, 1);
    const element = headers.typeAt(first);
    const extent = headers.typeAt(syntax.child(target, 2));
    if (element === null || extent === null || !headers.requirements().value(types, element, inputPosition, reports, syntax.span(first))) return null;
    const count = syntax.argumentCount(node);
    const kind = types.kind(element);
    const implicit = count === 0 && types.size(extent) !== 0 && (numeric(kind) !== null || kind === "Boolean"
        || accepts(types, element, types.primitive("Absence"), reports, syntax.span(node)));
    const required = implicit ? null : count;
    if (reports.stopped() || !checkArrayShape(types, extent, required, syntax.span(node), syntax.span(target), reports)) return null;
    let inputs = new TypeList();
    inputs.append(element);
    inputs.append(extent);
    const type = types.library("FixedArray", inputs);
    builder.decide(name, new CollectionHead("ArrayName", type, collection));
    builder.decide(target, new CollectionHead("ArrayTarget", type, collection));
    return new ArrayBuild(type, collection, required);
}

function checkOperands(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, node: NodeId,
    required: TypeId, literals: PendingOperands | null, reports: mut<Reports>): boolean {
    const types = headers.types();
    const count = syntax.argumentCount(node);
    if (!reports.admitWork("candidate", count, syntax.span(node))) return false;
    const first = syntax.firstArgument(node);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const operand = syntax.child(node, first + slot);
        const literal = literals === null ? null : literals.at(first + slot);
        if (literal !== null) {
            if (!literal.commit(syntax, builder, types, operand, required, reports)) return false;
            continue;
        }
        const actual = builder.action(operand);
        if (actual === null) return false;
        if (!builder.fit(syntax, headers, operand, required, actual.type, "Owned", reports)) {
            if (!reports.stopped()) reports.report(Finding.mismatch("CALL03", syntax.span(operand),
                syntax.span(syntax.child(node, 0)), types.kind(required), types.kind(actual.type)));
            return false;
        }
    }
    return true;
}

export function checkArray(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, node: NodeId,
    target: ArrayBuild, literals: PendingOperands | null, reports: mut<Reports>): ArrayBuild | null {
    const types = headers.types();
    return checkOperands(syntax, headers, builder, node, types.argument(target.type, 0), literals, reports) ? target : null;
}

export function checkFactory(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, call: NodeId,
    collection: Collection, literals: PendingOperands | null, reports: mut<Reports>): FinFrom | null {
    const callee = syntax.child(call, 0);
    const list = syntax.typeArguments(call);
    if (list === null || syntax.childCount(list) !== 1) {
        reports.report(Finding.arity(syntax.span(list ?? callee), null, 1, list === null ? 0 : syntax.childCount(list)));
        return null;
    }
    const count = syntax.argumentCount(call);
    if (count !== 1) {
        reports.report(Finding.callArity(syntax.span(call), syntax.span(callee), 1, count));
        return null;
    }
    const term = syntax.child(list, 0);
    const extent = headers.typeAt(term);
    if (extent === null) return null;
    const types = headers.types();
    const input = types.primitive("UInt32");
    if (!checkOperands(syntax, headers, builder, call, input, literals, reports)) return null;
    let args = new TypeList();
    args.append(extent);
    let cases = new TypeList();
    cases.append(types.library("Fin", args));
    cases.append(types.primitive("Absence"));
    const result = types.union(cases, reports, syntax.span(call));
    if (result === null) return null;
    let parameters = new ParameterList();
    parameters.append(input, "ReadArgument");
    const binding = types.bindings.owned;
    const signature = types.callable(parameters, result, binding);
    const target = new CollectionHead("FinFactory", signature, collection);
    if (syntax.staticLiteral(term) || builder.inputSource(term) !== null) builder.decide(term, new EvaluationAction("StaticArgument", extent));
    return new FinFrom(result, target);
}
