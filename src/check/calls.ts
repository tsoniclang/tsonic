import type { Family } from "../binding/links.js";
import type { Bindings } from "../binding/scopes.js";
import { conversionRule, type Scalar } from "../model/core.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { numeric, TypeList, type Types } from "../types/formation.js";
import { accepts } from "../types/relations.js";
import { type BodyBuilder, Conversion, ConversionTarget, EvaluationAction, NamedFunction, SourceCall, ValueCall } from "./operations.js";

export type NamedCallee = Family | Scalar;

export function namedCallee(syntax: Syntax, bindings: Bindings, owner: DeclarationId, call: NodeId): NamedCallee | null {
    let node = syntax.child(call, 0);
    while (syntax.kind(node) === "GroupedExpression") node = syntax.child(node, 0);
    if (syntax.kind(node) !== "ValueName") return null;
    const binding = bindings.value(syntax, bindings.blockScope(owner), node);
    return binding === null || binding === "Absence" || binding.kind === "Parameter" ? null : binding;
}

function argumentType(builder: BodyBuilder, node: NodeId): TypeId {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing checked argument");
    return action.type;
}

function mismatch(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, signature: TypeId,
    reports: mut<Reports>): uint32 | null {
    const count = types.parameterCount(signature);
    if (!reports.admitWork("candidate", count, syntax.span(call))) return null;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const node = syntax.child(call, slot + 1);
        const type = argumentType(builder, node);
        if (!accepts(types, types.parameterType(signature, slot), type, reports, syntax.span(node))) return slot;
    }
    return null;
}

function wrongArgument(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, signature: TypeId,
    slot: uint32, definition: NodeId | null): Finding {
    const node = syntax.child(call, slot + 1);
    const related = definition === null ? null : syntax.span(syntax.parameter(definition, slot));
    return Finding.mismatch("CALL03", syntax.span(node), related, types.kind(types.parameterType(signature, slot)),
        types.kind(argumentType(builder, node)));
}

function checkValue(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, reports: mut<Reports>): ValueCall | null {
    const callee = syntax.child(call, 0);
    const value = builder.action(callee);
    if (value === null) return null;
    const kind = types.kind(value.type);
    if (kind !== "Callable") {
        reports.report(Finding.mismatch("CALL01", syntax.span(callee), null, "Callable", kind));
        return null;
    }
    const count = types.parameterCount(value.type);
    const supplied = syntax.childCount(call) - 1;
    if (count !== supplied) {
        reports.report(Finding.callArity(syntax.span(call), syntax.span(callee), count, supplied));
        return null;
    }
    const wrong = mismatch(syntax, call, builder, types, value.type, reports);
    if (reports.stopped()) return null;
    if (wrong !== null) {
        reports.report(wrongArgument(syntax, call, builder, types, value.type, wrong, null));
        return null;
    }
    return new ValueCall(types.resultType(value.type), value.type);
}

function dominates(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, left: TypeId, right: TypeId,
    reports: mut<Reports>): boolean {
    const count = types.parameterCount(left);
    if (!reports.admitWork("candidate", count, syntax.span(call))) return false;
    let strict = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const actual = argumentType(builder, syntax.child(call, slot + 1)).index();
        const first = types.parameterType(left, slot).index() === actual;
        const second = types.parameterType(right, slot).index() === actual;
        if (!first && second) return false;
        if (first && !second) strict = true;
    }
    return strict;
}

function select(syntax: Syntax, call: NodeId, builder: BodyBuilder, headers: Headers, family: Family,
    reports: mut<Reports>): NamedFunction | null {
    const types = headers.types();
    const count = syntax.childCount(call) - 1;
    const site = syntax.span(call);
    let winner: uint32 | null = null;
    let applicable: Uint32Vector | null = null;
    let rejected: uint32 | null = null;
    let rejectedArgument: uint32 = 0;
    for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
        if (!reports.admitWork("candidate", 1, site)) return null;
        const declaration = family.at(slot);
        const definition = syntax.definition(declaration.index());
        if (syntax.parameterCount(definition) !== count) continue;
        if (!headers.resolved(declaration)) return null;
        if (syntax.typeParameterCount(definition) !== 0) {
            reports.report(Finding.unselected(syntax.span(syntax.child(call, 0)), syntax.span(syntax.child(definition, 0))));
            return null;
        }
        const signature = headers.callableType(declaration);
        const wrong = mismatch(syntax, call, builder, types, signature, reports);
        if (reports.stopped()) return null;
        if (wrong !== null) {
            if (rejected === null) {
                rejected = slot;
                rejectedArgument = wrong;
            }
            continue;
        }
        if (winner === null) {
            winner = slot;
            continue;
        }
        if (applicable === null) {
            applicable = new Uint32Vector(family.count());
            applicable.append(winner);
        }
        applicable.append(slot);
        const current = headers.callableType(family.at(winner));
        if (dominates(syntax, call, builder, types, signature, current, reports)) winner = slot;
        if (reports.stopped()) return null;
    }
    if (winner === null) {
        if (rejected === null) {
            const first = syntax.definition(family.at(0).index());
            reports.report(Finding.callArity(site, syntax.span(syntax.child(first, 0)), syntax.parameterCount(first), count));
        } else {
            const failed = family.at(rejected);
            reports.report(wrongArgument(syntax, call, builder, types, headers.callableType(failed), rejectedArgument,
                syntax.definition(failed.index())));
        }
        return null;
    }
    const declaration = family.at(winner);
    const signature = headers.callableType(declaration);
    if (applicable !== null) {
        for (let index: uint32 = 0; index < applicable.count(); index += 1) {
            const slot = applicable.at(index);
            if (slot === winner) continue;
            const other = family.at(slot);
            if (dominates(syntax, call, builder, types, signature, headers.callableType(other), reports)) continue;
            if (!reports.stopped()) {
                const name = syntax.child(syntax.definition(other.index()), 0);
                reports.report(Finding.ambiguousCall(site, syntax.span(name)));
            }
            return null;
        }
    }
    return new NamedFunction("FunctionTarget", signature, declaration, winner);
}

function conversion(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: mut<Types>, scalar: Scalar,
    reports: mut<Reports>): ConversionTarget | null {
    const count = syntax.childCount(call) - 1;
    if (!reports.admitWork("candidate", 1, syntax.span(call))) return null;
    if (count !== 1) {
        reports.report(Finding.callArity(syntax.span(call), syntax.span(syntax.child(call, 0)), 1, count));
        return null;
    }
    const node = syntax.child(call, 1);
    const argument = argumentType(builder, node);
    const kind = types.kind(argument);
    const source = numeric(kind);
    if (source === null) {
        reports.report(Finding.mismatch("CALL03", syntax.span(node), syntax.span(syntax.child(call, 0)), "Numeric", kind));
        return null;
    }
    const parameters = new TypeList();
    parameters.append(argument);
    const signature = types.callable(parameters, types.primitive(scalar.domain));
    return new ConversionTarget(signature, scalar, conversionRule(source, scalar.domain));
}

export function checkCall(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, call: NodeId,
    named: NamedCallee | null, reports: mut<Reports>): SourceCall | ValueCall | Conversion | null {
    for (let index: uint32 = 1; index < syntax.childCount(call); index += 1) {
        if (builder.action(syntax.child(call, index)) === null) return null;
    }
    if (named === null) return checkValue(syntax, call, builder, headers.types(), reports);
    const target = named.kind === "Scalar" ? conversion(syntax, call, builder, headers.types(), named, reports)
        : select(syntax, call, builder, headers, named, reports);
    if (target === null) return null;
    let callee = syntax.child(call, 0);
    while (syntax.kind(callee) === "GroupedExpression") {
        builder.decide(callee, new EvaluationAction("Group", target.type));
        callee = syntax.child(callee, 0);
    }
    builder.decide(callee, target);
    const result = headers.types().resultType(target.type);
    return target.kind === "ConversionTarget" ? new Conversion(result, target) : new SourceCall(result, target);
}
