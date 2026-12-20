import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { numeric, type Types } from "../types/formation.js";
import { accepts, implicitCopy, join } from "../types/relations.js";
import { checkCall, namedCallee, type NamedCallee } from "./calls.js";
import { PendingLiteral, PendingOperands, prepareLiteral, resolveOperands } from "./literals.js";
import { type Action, type BodyBuilder, type ExitKind, EvaluationAction, NamedFunction, ParameterAccess } from "./operations.js";

class Visit {
    readonly node: NodeId;
    readonly resultPosition: boolean;
    readonly callee: NamedCallee | null;
    next: uint32;
    literals: PendingOperands | null = null;
    blocked = false;
    private thenBlocked = false;

    constructor(syntax: Syntax, bindings: Bindings, owner: DeclarationId, node: NodeId, resultPosition: boolean) {
        this.node = node;
        this.resultPosition = resultPosition;
        this.callee = syntax.kind(node) === "Call" ? namedCallee(syntax, bindings, owner, node) : null;
        this.next = this.callee === null ? 0 : 1;
    }

    defer(this: mut<Visit>, literal: PendingLiteral): void {
        if (this.literals === null) this.literals = new PendingOperands();
        this.literals.add(this.next - 1, literal);
    }

    completeChild(this: mut<Visit>, syntax: Syntax, blocked: boolean): void {
        if (!blocked) return;
        const kind = syntax.kind(this.node);
        if (kind === "Conditional" && this.next === 2) this.thenBlocked = true;
        else if (kind === "Conditional" && this.next === 3) this.blocked = this.blocked || this.thenBlocked;
        else if (this.next === 1 || (kind !== "LogicalAnd" && kind !== "LogicalOr")) this.blocked = true;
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
    if (target.kind === "Scalar") {
        reports.report(Finding.unselected(syntax.span(node), null));
        return null;
    }
    if (target.kind === "Family") {
        const first = target.at(0);
        if (target.count() !== 1 || syntax.typeParameterCount(bindings.definition(first)) !== 0) {
            reports.report(Finding.unselected(syntax.span(node), syntax.span(bindings.nameNode(first))));
            return null;
        }
        if (!headers.resolved(first)) return null;
        return new NamedFunction("FunctionValue", headers.callableType(first), first, 0);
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
    if (kind === "Boolean" || kind === "Never") return true;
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
    if (kind === "Void" || other === "Void") {
        reports.report(Finding.mismatch("BODY03", syntax.span(kind === "Void" ? first : second), null, "Scalar", "Void"));
        return null;
    }
    if (kind !== "Absence" && other !== "Absence" && kind !== "Never" && other !== "Never") {
        if (kind !== "String" && kind !== "Boolean" && numeric(kind) === null) {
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

function decide(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId, builder: mut<BodyBuilder>,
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
        case "UnaryMinus":
        case "UnaryPlus": {
            const input = syntax.child(node, 0);
            const action = builder.action(input);
            if (action === null) return null;
            const kind = types.kind(action.type);
            if (numeric(kind) === null && kind !== "Never") {
                reports.report(Finding.mismatch("BODY03", syntax.span(input), null, "Numeric", kind));
                return null;
            }
            return new EvaluationAction(syntax.kind(node) === "UnaryMinus" ? "Negate" : "Positive", action.type);
        }
        case "LogicalNot":
        case "LogicalAnd":
        case "LogicalOr": return logical(syntax, builder, types, node, reports);
        case "StrictEqual":
        case "StrictNotEqual": return equality(syntax, builder, types, node, reports);
        case "Conditional":
            return conditional(syntax, builder, types, node, visit.resultPosition ? headers.resultType(owner) : null, reports);
        case "Call": return checkCall(syntax, headers, builder, node, visit.callee, visit.literals, reports);
        case "ExpressionStatement":
            return builder.action(syntax.child(node, 0)) === null ? null : new EvaluationAction("Discard", types.primitive("Void"));
        case "Return":
            return returned(syntax, builder, types, headers.annotation(owner), node, headers.resultType(owner), reports);
        default: throw new Error("Unexpected body operation");
    }
}

export function checkStatement(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId,
    builder: mut<BodyBuilder>, root: NodeId, reports: mut<Reports>): ExitKind | null {
    const pending = new List<Visit>();
    pending.append(new Visit(syntax, bindings, owner, root, false));
    while (pending.count() !== 0) {
        const visit = pending.at(pending.count() - 1);
        const node = visit.node;
        const kind = syntax.kind(node);
        if (visit.next < syntax.childCount(node)) {
            const child = syntax.child(node, visit.next);
            const result = kind === "Return" || (visit.resultPosition
                && (kind === "GroupedExpression" || (kind === "Conditional" && visit.next !== 0)));
            visit.next += 1;
            pending.append(new Visit(syntax, bindings, owner, child, result));
            continue;
        }
        pending.pop();
        if (kind === "IntegerLiteral" || kind === "FloatLiteral") {
            const literal = prepareLiteral(syntax, node, kind, reports);
            if (reports.stopped()) return null;
            if (literal !== null) pending.at(pending.count() - 1).defer(literal);
            continue;
        }
        if (visit.literals !== null && kind !== "Call") {
            const first = visit.literals.at(0);
            if (first !== null && kind === "GroupedExpression") {
                pending.at(pending.count() - 1).defer(first);
                continue;
            }
            if (first !== null && first.sign === null && (kind === "UnaryMinus" || kind === "UnaryPlus")) {
                const signed = new PendingLiteral(first.value, kind === "UnaryMinus" ? "Minus" : "Plus");
                pending.at(pending.count() - 1).defer(signed);
                continue;
            }
            const context = kind === "Return" || visit.resultPosition ? headers.resultType(owner) : null;
            resolveOperands(syntax, builder, headers.types(), node, visit.literals, context, reports);
            if (reports.stopped()) return null;
        }
        const action = decide(syntax, bindings, headers, owner, builder, visit, reports);
        if (reports.stopped()) return null;
        if (action !== null) builder.decide(node, action);
        const blocked = visit.blocked || (action !== null && headers.types().kind(action.type) === "Never");
        if (pending.count() === 0) {
            if (action === null) return null;
            if (blocked) return "NoReturn";
            return kind === "Return" ? "Return" : "Normal";
        }
        pending.at(pending.count() - 1).completeChild(syntax, blocked);
    }
    throw new Error("Missing statement");
}
