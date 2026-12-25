import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { issueKIND03, issueLOCAL01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { ConstantValue, LocalValue } from "../../names/declarations/symbol.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { isStaticLiteral, staticLiteral } from "../../signatures/inputs/static.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { localConst } from "../../syntax/tokens/operation-roles.js";
import { Local } from "../../syntax/nodes/statement.js";
import { kindBoolean, kindUnion } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId, StaticRead } from "../rows/expressions.js";
import type { LocalId } from "../rows/locals.js";
import type { Context } from "../context/context.js";

// Whether a value of the type can be a static argument.
function scalar(types: Types, type: TypeId): boolean { return types.kind(type).numeric() || types.kind(type).same(kindBoolean); }

// Whether a constant of the type can get a value that decides something in the bodies that read it.
export function decisive(types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    return kind.numeric() || kind.same(kindBoolean) || kind.same(kindUnion);
}

// The declaration has a finding, so the uses of its name have none. The written type alone can still rule out a static argument.
export function refuseLocal(context: mut<Context>, rows: mut<TypedRows>, node: NodeId): void {
    rows.locals.refuse(node);
    const data = context.bindings.syntax().production(node);
    if (!is<Local>(data) || !data.role.same(localConst)) return;
    const type = data.annotation === null ? null : context.headers.typeAt(data.annotation.of(node));
    if (type === null || scalar(context.headers.types(), type)) context.flow.refused.insert(node.position, 0, 0);
}

// The answer that the driver has for this declaration or request.
export function recall(context: Context, rows: mut<TypedRows>, node: NodeId, id: ExpressionId): void {
    const term = context.tried ? null : context.headers.learned(node);
    if (term === null) return;
    const domain = context.headers.types().staticDomain(term);
    if (domain !== null && domain.same(rows.expressions.at(id).type)) rows.known.learn(id, context.headers.types().staticValue(term));
}

// Store the term on the ordinary root region, or the type of the local if there is no term. A move or a join can invalidate it.
export function remember(context: mut<Context>, rows: mut<TypedRows>, local: LocalId, node: NodeId, id: ExpressionId): void {
    if (!context.bindings.inputLocal(node) && !context.bindings.hasRequests(context.declaration)) return;
    const type = rows.locals.at(local).type;
    const term = termOf(context, rows, type, node, id);
    if (term === null && !rows.known.settled(id)) return;
    const region = rows.places.regions.root(local.position + 1);
    context.flow.inputs.insert(node.position, 0, region.position);
    context.flow.facts.set(region, term ?? type);
}

function termOf(context: mut<Context>, rows: TypedRows, type: TypeId, node: NodeId, id: ExpressionId): TypeId | null {
    if (!scalar(context.headers.types(), type)) return null;
    const known = rows.known.constant(rows.expressions, id);
    const meaning = rows.expressions.at(id).meaning;
    const term = is<StaticRead>(meaning) ? meaning.term : is<Scalar>(known) ? context.headers.editTypes().constant(known)
        : context.headers.learned(node);
    const domain = term === null ? null : context.headers.types().staticDomain(term);
    return domain !== null && domain.same(type) ? term : null;
}

// Whether a move or a join has ended the value of the local that is read here.
function ended(context: Context, site: NodeId, local: NodeId, reports: mut<Reports>): boolean {
    const fact = context.flow.staticFact(local);
    if (fact === null || fact.term !== null) return false;
    const syntax = context.bindings.syntax();
    reports.report(Finding.plain(issueLOCAL01, syntax.span(site), syntax.span(syntax.child(local, 0))));
    return true;
}

// The operand of a request takes the value of a constant local from its initializer, so the local has to be there still.
export function present(context: Context, operand: NodeId, reports: mut<Reports>): boolean {
    const end = context.bindings.syntax().subtreeEnd(operand);
    for (let i = operand.position; i < end; i += 1) {
        const site = new Id<Node>(i);
        const source = context.bindings.reads(site) ? context.bindings.value(site) : null;
        if (is<LocalValue>(source) && ended(context, site, source.site, reports)) return false;
    }
    return true;
}

function value(context: Context, site: NodeId, binder: NodeId | null, reports: mut<Reports>): TypeId | null {
    const syntax = context.bindings.syntax();
    const source = context.bindings.inputSource(site);
    if (is<ConstantValue>(source)) {
        const answer = context.headers.term(source.owner);
        // Without an answer its request has a finding.
        return answer;
    }
    if (is<LocalValue>(source)) {
        if (ended(context, site, source.site, reports)) return null;
        const fact = context.flow.staticFact(source.site);
        const known = fact === null ? null : fact.term;
        if (known !== null && context.headers.types().staticDomain(known) !== null) return known;
        // A question by itself has only the answers of its locals.
        const term = context.asked ? context.headers.learned(source.site) : null;
        if (term !== null) return term;
        // Nobody asked for the value any more, so it says nothing.
        if (context.headers.unanswered(source.site)) return null;
        if (context.flow.refused.lookup(source.site.position, 0) !== null) return null;
    }
    reports.report(Finding.plain(issueKIND03, syntax.span(site), binder === null ? null : syntax.span(binder)));
    return null;
}

// Direct arguments, constructor heads, local annotations, patterns and arrows all use the same prepared ranges.
export function resolve(context: mut<Context>, site: NodeId, reports: mut<Reports>): boolean {
    const count = context.headers.inputs(site);
    if (count === 0) return true;
    let terms = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const input = context.headers.input(site, i);
        const data = context.bindings.staticInput(input);
        const term = value(context, input, data === null ? null : data.binder, reports);
        if (term === null) return false;
        terms.append(term);
    }
    return context.headers.resolve(context.bindings, site, terms, reports);
}

// The same literal can fit one declaration and be outside the domain of another.
export function writtenType(context: mut<Context>, site: NodeId, binder: NodeId, domain: TypeId | null,
    reports: mut<Reports>): TypeId | null {
    if (domain !== null && context.bindings.inputSource(site) !== null && context.bindings.staticInput(site) === null) {
        return value(context, site, binder, reports);
    }
    if (!resolve(context, site, reports)) return null;
    const written = context.headers.typeAt(site);
    if (written !== null) return written;
    const syntax = context.bindings.syntax();
    // A name of a value may fit another overload. Here the parameter requires a type.
    if (!isStaticLiteral(syntax, site) && context.bindings.inputSource(site) === null) throw new Error("Expected a written type argument");
    const term = domain === null ? null : staticLiteral(syntax, context.headers.editTypes(), site, domain, reports);
    if (term === null && !reports.stopped()) reports.report(Finding.plain(issueKIND03, syntax.span(site), syntax.span(binder)));
    return term;
}
