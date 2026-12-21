import type { ThreadUse } from "../signatures/threads.js";
import { namedInput } from "./static-inputs.js";
import type { LocalFlow } from "./locals.js";
import { staticLiteral } from "../signatures/static.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { Choice } from "../platform/choice.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { findClaim, permitsTransfer } from "../signatures/contracts.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { libraryKind, TypeList, type Types } from "../types/formation.js";
import type { Environment } from "../types/substitution.js";
import type { BodyBuilder } from "./contexts.js";
import type { PendingOperands } from "./literals.js";
import type { Action, MethodSelection } from "./operations.js";
import type { PendingArrow } from "./closures.js";

export class Candidate {
    readonly position: uint32;
    readonly signature: TypeId;
    readonly actuals: TypeList | null;

    readonly threadUses: List<ThreadUse> | null;

    constructor(position: uint32, signature: TypeId, actuals: TypeList | null, uses: List<ThreadUse> | null = null) {
        this.threadUses = uses;
        this.position = position;
        this.signature = signature;
        this.actuals = actuals;
    }
}

class Equation {
    readonly formal: TypeId;
    readonly actual: TypeId;

    constructor(formal: TypeId, actual: TypeId) {
        this.formal = formal;
        this.actual = actual;
    }
}

class Solution {
    readonly type: TypeId;
    readonly site: Span;
    readonly defaulted: boolean;

    constructor(type: TypeId, site: Span, defaulted: boolean) {
        this.type = type;
        this.site = site;
        this.defaulted = defaulted;
    }
}

function matchingComponents(types: Types, arm: TypeId, signature: TypeId): boolean {
    if (types.resultBinding(arm).index !== types.resultBinding(signature).index) return false;
    const result = types.resultType(arm);
    if (!types.open(result) && result.index() !== types.resultType(signature).index()) return false;
    for (let slot: uint32 = 0; slot < types.parameterCount(arm); slot += 1) {
        if (types.parameterAccess(arm, slot) !== types.parameterAccess(signature, slot)) return false;
        const parameter = types.parameterType(arm, slot);
        if (!types.open(parameter) && parameter.index() !== types.parameterType(signature, slot).index()) return false;
    }
    return true;
}

function equationHead(syntax: Syntax, types: Types, formal: TypeId, argument: Action | PendingArrow, site: Span,
    reports: mut<Reports>): TypeId {
    if (types.kind(formal) !== "Union" || !types.open(formal)) return formal;
    if (argument.kind !== "Arrow" && types.kind(argument.type) !== "Callable") return formal;
    const arity = argument.kind === "Arrow" ? syntax.parameterCount(argument.site) : types.parameterCount(argument.type);
    const count = types.alternativeCount(formal);
    if (!reports.admitWork("candidate", count, site)) return formal;
    let found: TypeId | null = null;
    for (let index: uint32 = 0; index < count; index += 1) {
        const arm = types.alternative(formal, index);
        const kind = types.kind(arm);
        if (kind === "Variable" || kind === "Application") return formal;
        if (kind !== "Callable" || types.parameterCount(arm) !== arity) continue;
        const signature = argument.kind === "Arrow" ? argument.shape(syntax, arm, reports) : argument.type;
        if (reports.stopped()) return formal;
        if (signature === null) continue;
        if (!reports.admitWork("candidate", arity + 1, site)) return formal;
        if (!matchingComponents(types, arm, signature)) continue;
        if (found !== null) return formal;
        found = arm;
    }
    return found ?? formal;
}

class Solutions {
    private values = new List<Solution | null>();
    private seen = new PairIndex();
    private pending = new List<Equation>();
    private readonly owner: DeclarationId;
    private readonly explicit: uint32;

    constructor(owner: DeclarationId, explicit: uint32, count: uint32) {
        this.owner = owner;
        this.explicit = explicit;
        for (let slot: uint32 = 0; slot < count; slot += 1) this.values.append(null);
    }

    assign(this: mut<Solutions>, slot: uint32, value: TypeId, site: Span): void {
        this.values.replace(slot, new Solution(value, site, false));
    }

    at(slot: uint32): TypeId | null { return this.values.at(slot)?.type ?? null; }

    site(slot: uint32): Span {
        const solution = this.values.at(slot);
        if (solution === null) throw new Error("Missing inference site");
        return solution.site;
    }

    matchArrow(this: mut<Solutions>, syntax: Syntax, headers: Headers, formal: TypeId, arrow: NodeId, reports: mut<Reports>): boolean {
        const types = headers.types();
        if (!types.open(formal) || types.kind(formal) !== "Callable") return true;
        const count = syntax.parameterCount(arrow);
        if (count !== types.parameterCount(formal)) return true;
        if (!reports.admitWork("candidate", count + 1, syntax.span(arrow))) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const parameter = syntax.parameter(arrow, slot);
            if (syntax.localType(parameter) === null) continue;
            const actual = headers.typeAt(parameter);
            if (actual === null || !this.match(types, types.parameterType(formal, slot), actual, syntax.span(parameter), reports)) return false;
        }
        const result = syntax.arrowResult(arrow);
        if (result === null) return true;
        const actual = headers.typeAt(result);
        return actual !== null && this.match(types, types.resultType(formal), actual, syntax.span(result), reports);
    }

    match(this: mut<Solutions>, types: Types, formal: TypeId, actual: TypeId, site: Span,
        reports: mut<Reports>): boolean {
        if (types.kind(actual) === "Never") return true;
        this.pending.append(new Equation(formal, actual));
        while (this.pending.count() > 0) {
            const pair = this.pending.pop();
            const input = pair.formal;
            const value = pair.actual;
            if (!types.open(input)) continue;
            const kind = types.kind(input);
            if (kind === "Variable") {
                const variable = types.variable(input);
                const position = variable.position;
                if (variable.declaration.index() !== this.owner.index() || position < this.explicit) continue;
                const known = this.at(position);
                if (known !== null && known.index() !== value.index()) return false;
                if (known === null) this.assign(position, value, site);
                continue;
            }
            if (types.kind(value) !== kind || this.seen.insert(input.index(), value.index(), 0) !== null) continue;
            if (kind === "Nominal" || kind === "Application" || libraryKind(kind) !== null) {
                const equal = kind === "Nominal"
                    ? types.nominalOwner(input).index() === types.nominalOwner(value).index()
                    : kind !== "Application" || types.applicationHead(input).index() === types.applicationHead(value).index();
                if (!equal) continue;
                const count = types.argumentCount(input);
                if (!reports.admitWork("candidate", count, site)) return false;
                for (let next = count; next > 0; next -= 1) {
                    this.pending.append(new Equation(types.argument(input, next - 1), types.argument(value, next - 1)));
                }
            } else if (kind === "Callable") {
                const count = types.parameterCount(input);
                if (types.parameterCount(value) !== count) continue;
                if (!reports.admitWork("candidate", count + 1, site)) return false;
                this.pending.append(new Equation(types.resultType(input), types.resultType(value)));
                for (let next = count; next > 0; next -= 1) {
                    this.pending.append(new Equation(types.parameterType(input, next - 1), types.parameterType(value, next - 1)));
                }
            }
        }
        return true;
    }

    defaultLiteral(this: mut<Solutions>, types: mut<Types>, input: TypeId, literals: PendingOperands, position: uint32, site: Span): boolean {
        if (types.kind(input) !== "Variable") return true;
        const variable = types.variable(input);
        if (variable.declaration.index() !== this.owner.index()) return true;
        const slot = variable.position;
        const known = this.values.at(slot);
        if (known !== null && !known.defaulted) return true;
        const literal = literals.at(position);
        if (literal === null) return true;
        const inferred = types.primitive(literal.value.defaultDomain());
        if (known !== null) return known.type.index() === inferred.index();
        this.values.replace(slot, new Solution(inferred, site, true));
        return true;
    }
}

function outerContext(headers: Headers, builder: mut<BodyBuilder>, method: MethodSelection, reports: mut<Reports>, site: Span): Environment | null {
    if (method.bound !== null) return headers.conformance.contracts.atHead(method.bound).environment;
    const receiver = builder.action(method.base);
    if (receiver === null) throw new Error("Missing member receiver");
    return builder.substitutions.receiver(headers.types(), receiver.type, reports, site);
}

type Trial = Choice<Candidate, Finding>;

export function infer(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, call: NodeId, position: uint32,
    declaration: DeclarationId, signature: TypeId, method: MethodSelection | null,
    literals: PendingOperands | null, locals: mut<LocalFlow> | null, reports: mut<Reports>): Trial | null {
    const types = headers.types();
    const definition = syntax.definition(declaration.index());
    const list = syntax.typeParameters(definition);
    const supplied = syntax.typeArguments(call);
    const explicit = supplied === null ? 0 : syntax.childCount(supplied);
    const count = list === null ? 0 : syntax.childCount(list);
    const site = syntax.span(call);
    if (supplied !== null && explicit > count) {
        return Choice.right(Finding.arity(syntax.span(supplied), syntax.span(syntax.definitionName(definition)), count, explicit));
    }
    if (list === null) return Choice.left(new Candidate(position, signature, null));
    if (!reports.admitWork("candidate", count, site)) return null;
    const solution = new Solutions(declaration, explicit, count);
    const parameters = new TypeList();
    let hasConstructor = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (supplied !== null && slot < explicit) {
            const node = syntax.child(supplied, slot);
            const domain = types.binderDomain(declaration, slot);
            const literal = syntax.staticLiteral(node);
            const source = builder.inputSource(node);
            const named = source !== null;
            let actual: TypeId | null;
            if (literal) actual = domain === null ? null : staticLiteral(syntax, types, node, domain, reports);
            else if (named && domain !== null) {
                if (locals === null) throw new Error("Missing explicit argument scope");
                if (!builder.preparation.trial() && source.kind === "Local" && !locals.writes.readableInput(node)) {
                    return Choice.right(Finding.local("LOCAL01", syntax.span(node), syntax.span(syntax.child(source.declaration, 0))));
                }
                const input = namedInput(syntax, headers, builder, locals, node, domain, reports);
                if (input === "Unavailable") return null;
                actual = input;
            } else actual = headers.typeAt(node);
            if (reports.stopped() || builder.preparation.pending()) return null;
            if (actual === null && !literal && !named) return null;
            if (actual === null || types.staticDomain(actual)?.index() !== domain?.index()) {
                return Choice.right(Finding.staticArgument(syntax.span(node), syntax.span(syntax.child(list, slot))));
            }
            const expected = types.binderArity(declaration, slot);
            const arity = types.constructorArity(actual);
            if (arity !== expected) {
                return Choice.right(Finding.kindArgument(syntax.span(node), syntax.span(syntax.child(list, slot)), expected, arity));
            }
            const reason = headers.requirements().get(declaration, slot);
            if (reason !== null && types.kind(actual) === "Void") return Choice.right(Finding.simple(reason, syntax.span(node)));
            if (arity > 0) hasConstructor = true;
            solution.assign(slot, actual, syntax.span(node));
            parameters.append(actual);
        } else {
            if (types.binderArity(declaration, slot) !== 0) {
                return Choice.right(Finding.member("CALL06", site, syntax.span(syntax.child(list, slot))));
            }
            parameters.append(types.parameter(declaration, slot));
        }
    }
    const substitutions = builder.substitutions;
    if (count > explicit) {
        const domain = hasConstructor ? substitutions.apply(types, declaration, signature, parameters, reports, site) : signature;
        if (domain === null) return null;
        const inputs = types.parameterCount(domain);
        if (!reports.admitWork("candidate", inputs, site)) return null;
        const first = syntax.firstArgument(call);
        for (let slot: uint32 = 0; slot < inputs; slot += 1) {
            if (literals !== null && literals.at(first + slot) !== null) continue;
            const node = syntax.child(call, first + slot);
            const argument = literals?.arrow(first + slot) ?? builder.action(node);
            if (argument === null) throw new Error("Missing input equation");
            const formal = equationHead(syntax, types, types.parameterType(domain, slot), argument, syntax.span(node), reports);
            if (reports.stopped()) return null;
            const matches = argument.kind === "Arrow"
                ? solution.matchArrow(syntax, headers, formal, argument.site, reports)
                : solution.match(types, formal, argument.type, syntax.span(node), reports);
            if (!matches) {
                if (reports.stopped()) return null;
                return Choice.right(Finding.member("CALL06", syntax.span(node), syntax.span(syntax.parameter(definition, slot))));
            }
        }
        if (literals !== null) {
            for (let slot: uint32 = 0; slot < inputs; slot += 1) {
                const origin = syntax.span(syntax.child(call, first + slot));
                if (!solution.defaultLiteral(types, types.parameterType(domain, slot), literals, first + slot, origin)) {
                    return Choice.right(Finding.member("CALL06", origin, syntax.span(syntax.parameter(definition, slot))));
                }
            }
        }
    }
    const argumentsList = new TypeList();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const actual = solution.at(slot);
        const binder = syntax.span(syntax.child(list, slot));
        if (actual === null) return Choice.right(Finding.member("CALL06", site, binder));
        if (types.staticDomain(actual)?.index() !== types.binderDomain(declaration, slot)?.index()) {
            return Choice.right(Finding.staticArgument(solution.site(slot), binder));
        }
        const reason = headers.requirements().get(declaration, slot);
        if (types.kind(actual) === "Void" && reason !== null) return Choice.right(Finding.simple(reason, solution.site(slot)));
        argumentsList.append(actual);
    }
    const context = substitutions.bind(types, declaration, argumentsList, reports, site);
    if (context === null) return null;
    const claims = headers.conformance.contracts;
    let enclosing: Environment | null = null;
    let uses: List<ThreadUse> | null = null;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const actual = argumentsList.at(slot);
        const formal = types.parameter(declaration, slot);
        const origin = solution.site(slot);
        const requirements = claims.forType(formal);
        if (types.threadConstrained(declaration, slot)) uses ??= new List<ThreadUse>();
        if (!permitsTransfer(syntax, types, headers.formation().annotations, formal, actual, uses, reports, origin)
            || (requirements !== null && types.kind(actual) === "Void")) {
            if (reports.stopped()) return null;
            return Choice.right(Finding.member("BOUND01", origin, syntax.span(syntax.child(list, slot))));
        }
        if (requirements === null) continue;
        if (method !== null && method.access !== "Static" && enclosing === null) {
            enclosing = outerContext(headers, builder, method, reports, site);
            if (enclosing === null) return null;
        }
        const nominal = types.kind(actual) === "Nominal" ? types.nominalOwner(actual) : null;
        if (nominal !== null && !builder.preparation.requireHeader(syntax, headers.inputs.pending(nominal), call, reports)) return null;
        const receiver = nominal === null ? actual : headers.declaredType(nominal);
        for (let index: uint32 = 0; index < requirements.count(); index += 1) {
            const required = requirements.at(index);
            if (!reports.admitWork("conformance", 1, origin)) return null;
            if (findClaim(types, substitutions, claims, receiver, actual, required, enclosing, context, reports, origin) === null) {
                if (reports.stopped()) return null;
                return Choice.right(Finding.member("BOUND01", origin, syntax.span(required.head)));
            }
        }
    }
    const result = substitutions.project(types, context, signature, reports, site);
    return result === null ? null : Choice.left(new Candidate(position, result, argumentsList, uses));
}
