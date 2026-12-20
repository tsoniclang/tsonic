import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { accepts, implicitCopy, join } from "../types/relations.js";
import { type Action, type BodyBuilder, EvaluationAction, FunctionValue, ParameterAccess } from "./operations.js";

class Visit {
    readonly node: NodeId;
    readonly resultPosition: boolean;
    readonly finish: boolean;

    constructor(node: NodeId, resultPosition: boolean, finish: boolean) {
        this.node = node;
        this.resultPosition = resultPosition;
        this.finish = finish;
    }
}

function name(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers,
    visit: Visit, reports: mut<Reports>): Action | null {
    const types = headers.types();
    const node = visit.node;
    const target = bindings.value(syntax, bindings.blockScope(owner), node);
    if (target === null) {
        const name = syntax.nameId(node);
        if (bindings.broken(name, false)) return null;
        const origin = bindings.importedType(name);
        const issue = origin === null ? Finding.missingValue(syntax.span(node), syntax.spelling(node))
            : Finding.link("LINK06", syntax.span(node), syntax.spelling(node), syntax.span(origin));
        reports.report(issue);
        return null;
    }
    if (target === "Absence") return new EvaluationAction("Absence", types.primitive("Absence"));
    if (target.kind === "Family") {
        const first = target.at(0);
        if (target.count() !== 1 || syntax.typeParameterCount(bindings.definition(first)) !== 0) {
            reports.report(Finding.unselected(syntax.span(node), syntax.span(bindings.nameNode(first))));
            return null;
        }
        if (!headers.resolved(first)) return null;
        return new FunctionValue(headers.callableType(first), first);
    }
    const position = target.slot;
    const type = types.parameterType(headers.callableType(owner), position);
    if (!visit.resultPosition) return new ParameterAccess("ParameterRead", type, position);
    if (!implicitCopy(types, type, reports, syntax.span(node))) {
        if (!reports.stopped()) {
            const parameter = syntax.parameter(bindings.definition(owner), position);
            reports.report(Finding.mismatch("BODY04", syntax.span(node), syntax.span(parameter),
                "ImplicitlyCopyable", types.kind(type)));
        }
        return null;
    }
    return new ParameterAccess("ParameterCopy", type, position);
}

function condition(syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId, reports: mut<Reports>): boolean {
    const operand = builder.action(node);
    if (operand === null) return false;
    const kind = types.kind(operand.type);
    if (kind === "Boolean") return true;
    reports.report(Finding.mismatch("BODY03", syntax.span(node), null, "Boolean", kind));
    return false;
}

function logical(syntax: Syntax, builder: BodyBuilder, types: mut<Types>, node: NodeId, reports: mut<Reports>): Action | null {
    const kind = syntax.kind(node);
    const left = condition(syntax, builder, types, syntax.child(node, 0), reports);
    if (reports.stopped()) return null;
    if (kind === "LogicalNot") return left ? new EvaluationAction("Not", types.primitive("Boolean")) : null;
    const right = condition(syntax, builder, types, syntax.child(node, 1), reports);
    if (!left || !right) return null;
    return new EvaluationAction(kind === "LogicalAnd" ? "AndThen" : "OrElse", types.primitive("Boolean"));
}

function equality(syntax: Syntax, builder: BodyBuilder, types: mut<Types>, node: NodeId, reports: mut<Reports>): Action | null {
    const first = syntax.child(node, 0);
    const second = syntax.child(node, 1);
    const left = builder.action(first);
    const right = builder.action(second);
    if (left === null || right === null) return null;
    const kind = types.kind(left.type);
    const other = types.kind(right.type);
    if (kind !== "Absence" && other !== "Absence") {
        if (kind !== "String" && kind !== "Boolean") {
            reports.report(Finding.mismatch("BODY03", syntax.span(first), null, "Scalar", kind));
            return null;
        }
        if (left.type.index() !== right.type.index()) {
            reports.report(Finding.mismatch("BODY03", syntax.span(second), syntax.span(first), kind, other));
            return null;
        }
    }
    const operation = syntax.kind(node) === "StrictEqual" ? "Equal" : "NotEqual";
    return new EvaluationAction(operation, types.primitive("Boolean"));
}

function conditional(syntax: Syntax, builder: BodyBuilder, types: mut<Types>, node: NodeId, expected: TypeId | null,
    reports: mut<Reports>): Action | null {
    const valid = condition(syntax, builder, types, syntax.child(node, 0), reports);
    if (reports.stopped()) return null;
    const first = syntax.child(node, 1);
    const second = syntax.child(node, 2);
    const left = builder.action(first);
    const right = builder.action(second);
    if (left === null || right === null) return null;
    const type = join(types, left.type, right.type, expected, reports, syntax.span(node));
    if (type === null) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY03", syntax.span(second), syntax.span(first),
                types.kind(left.type), types.kind(right.type)));
        }
        return null;
    }
    return valid ? new EvaluationAction("Conditional", type) : null;
}

function returned(syntax: Syntax, builder: BodyBuilder, types: mut<Types>, annotation: NodeId, node: NodeId, expected: TypeId,
    reports: mut<Reports>): Action | null {
    const bare = syntax.childCount(node) === 0;
    const value = bare ? node : syntax.child(node, 0);
    const actual = bare ? types.primitive("Void") : builder.action(value)?.type ?? null;
    if (actual === null) return null;
    if (!accepts(types, expected, actual, reports, syntax.span(value))) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY02", syntax.span(value), syntax.span(annotation),
                types.kind(expected), types.kind(actual)));
        }
        return null;
    }
    return new EvaluationAction("Return", expected);
}

function decide(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId, builder: BodyBuilder,
    visit: Visit, reports: mut<Reports>): Action | null {
    const node = visit.node;
    const types = headers.types();
    switch (syntax.kind(node)) {
        case "TrueLiteral": return new EvaluationAction("True", types.primitive("Boolean"));
        case "FalseLiteral": return new EvaluationAction("False", types.primitive("Boolean"));
        case "StringLiteral": return new EvaluationAction("String", types.primitive("String"));
        case "NullLiteral": return new EvaluationAction("Absence", types.primitive("Absence"));
        case "ValueName": return name(syntax, bindings, owner, headers, visit, reports);
        case "GroupedExpression": {
            const child = builder.action(syntax.child(node, 0));
            return child === null ? null : new EvaluationAction("Group", child.type);
        }
        case "LogicalNot":
        case "LogicalAnd":
        case "LogicalOr": return logical(syntax, builder, types, node, reports);
        case "StrictEqual":
        case "StrictNotEqual": return equality(syntax, builder, types, node, reports);
        case "Conditional":
            return conditional(syntax, builder, types, node, visit.resultPosition ? headers.resultType(owner) : null, reports);
        case "Return":
            return returned(syntax, builder, types, headers.annotation(owner), node, headers.resultType(owner), reports);
        default: throw new Error("Unexpected body operation");
    }
}

export function checkStatement(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId,
    builder: mut<BodyBuilder>, root: NodeId, reports: mut<Reports>): boolean {
    const pending = new List<Visit>();
    pending.append(new Visit(root, false, false));
    while (pending.count() !== 0) {
        const visit = pending.pop();
        const node = visit.node;
        const count = syntax.childCount(node);
        if (!visit.finish && count !== 0) {
            const kind = syntax.kind(node);
            pending.append(new Visit(node, visit.resultPosition, true));
            for (let end = count; end > 0; end -= 1) {
                const child = syntax.child(node, end - 1);
                const result = kind === "Return" || (visit.resultPosition
                    && (kind === "GroupedExpression" || (kind === "Conditional" && end > 1)));
                pending.append(new Visit(child, result, false));
            }
        } else {
            const action = decide(syntax, bindings, headers, owner, builder, visit, reports);
            if (reports.stopped()) return false;
            if (action !== null) builder.decide(node, action);
        }
    }
    return builder.action(root) !== null;
}
