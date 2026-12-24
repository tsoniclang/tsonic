import { IdList } from "../base/id-list.js";
import { issueKIND03, issueLOCAL01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { ConstantValue, LocalValue } from "../names/symbol.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import { isStaticLiteral, staticLiteral } from "../signatures/static.js";
import type { NodeId } from "../syntax/node.js";
import { kindBoolean, kindUnion } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
import type { TypedRows } from "./body.js";
import { type ExpressionId, StaticRead } from "./expressions.js";
import type { LocalId } from "./locals.js";
import type { Context } from "./context.js";

// Whether a constant of the type can get a value that decides something in the bodies that read it.
export function decisive(types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    return kind.numeric() || kind.same(kindBoolean) || kind.same(kindUnion);
}

// The answer that the driver has for this declaration or request.
export function recall(context: Context, rows: mut<TypedRows>, node: NodeId, id: ExpressionId): void {
    const term = context.tried ? null : context.headers.learned(node);
    if (term === null) return;
    const domain = context.headers.types().staticDomain(term);
    if (domain !== null && domain.same(rows.expressions.at(id).type)) rows.known.learn(id, context.headers.types().staticValue(term));
}

// Store the term on the ordinary root region. A move or a join can invalidate it.
export function remember(context: mut<Context>, rows: mut<TypedRows>, local: LocalId, node: NodeId, id: ExpressionId): void {
    if (!context.bindings.inputLocal(node)) return;
    const kind = context.headers.types().kind(rows.locals.at(local).type);
    if (!kind.numeric() && !kind.same(kindBoolean)) return;
    const known = rows.known.constant(rows.expressions, id);
    const meaning = rows.expressions.at(id).meaning;
    const term = is<StaticRead>(meaning) ? meaning.term : is<Scalar>(known) ? context.headers.editTypes().constant(known)
        : context.headers.learned(node);
    if (term === null) return;
    const domain = context.headers.types().staticDomain(term);
    if (domain === null || !domain.same(rows.locals.at(local).type)) return;
    const region = rows.places.regions.root(local.position + 1);
    context.flow.inputs.insert(node.position, 0, region.position);
    context.flow.facts.set(region, term);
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
        const fact = context.flow.staticFact(source.site);
        if (fact !== null) {
            if (fact.term !== null) return fact.term;
            const name = syntax.child(source.site, 0);
            reports.report(Finding.plain(issueLOCAL01, syntax.span(site), syntax.span(name)));
            return null;
        }
        // A question by itself has only the answers of its locals.
        const term = context.asked ? context.headers.learned(source.site) : null;
        if (term !== null) return term;
        // Nobody asked for the value any more, so it says nothing.
        if (context.headers.unanswered(source.site)) return null;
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
    if (!isStaticLiteral(syntax, site)) throw new Error("Expected a static literal");
    const term = domain === null ? null : staticLiteral(syntax, context.headers.editTypes(), site, domain, reports);
    if (term === null && !reports.stopped()) reports.report(Finding.plain(issueKIND03, syntax.span(site), syntax.span(binder)));
    return term;
}
