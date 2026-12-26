import { IdList } from "../../base/identity/list.js";
import { issueLOOP03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { Contract } from "../../signatures/contracts/contracts.js";
import { CallableHeader, ClassHeader } from "../../signatures/types/publication.js";
import { kindInterface, kindNominal } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { Callee, PartialCall } from "../inputs/callee.js";
import type { Context } from "../context/context.js";
import { fail } from "../branches/exits.js";
import type { ExpressionId, TypedExpression } from "../rows/expressions.js";
import { term } from "../places/findings.js";
import { requiredHeader } from "../inference/interfaces.js";
import { Asking } from "../rows/statements.js";
import { Requirement } from "../rows/targets.js";

// The only claim for `Indexed` of a class or of a type parameter. Null if there is none, or a second one.
function claimOf(context: Context, type: TypeId, owner: DeclarationId): Contract | null {
    const types = context.headers.types();
    const header = types.kind(type).same(kindNominal) ? context.headers.at(types.nominalOwner(type)) : null;
    const claimant: TypeId = is<ClassHeader>(header) ? header.type : type;
    let found: Contract | null = null;
    for (let i: uint32 = 0; i < context.headers.claimCount(claimant); i += 1) {
        const claim = context.headers.claim(claimant, i);
        if (!claim.environment.owner.same(owner)) continue;
        if (found !== null) return null;
        found = claim;
    }
    return found;
}

// What a call of a function of the interface leads to. Null if the class does not have the function; that has a finding.
function calleeOf(context: Context, type: TypeId, required: DeclarationId, claim: Contract | null): Callee | null {
    const kind = context.headers.types().kind(type);
    const method = claim !== null && kind.same(kindNominal) ? context.headers.implementation(claim.head, required) : required;
    if (method === null) return null;
    const header = context.headers.at(method);
    if (!is<CallableHeader>(header)) return null;
    if (claim === null || kind.same(kindNominal)) return new Callee(method, type, header, null, null);
    const signature = context.headers.requirement(claim.head, required);
    if (signature === null) return null;
    const bound = new Requirement(claim.head, required, signature);
    return new Callee(required, type, requiredHeader(context, bound, header), claim.head, null);
}

function asked(context: mut<Context>, rows: mut<TypedRows>, source: ExpressionId, callee: Callee | null,
    reports: mut<Reports>): ExpressionId | null {
    if (callee === null) return null;
    const node = rows.expressions.at(source).node;
    const target = callee.select(context, node, source, reports);
    if (target === null || is<PartialCall>(target)) return null;
    const call = rows.call(target, source, new IdList<TypedExpression>(), null, false);
    const id = rows.expression(node, context.headers.types().resultType(target.header.signature), call);
    rows.fail(id);
    return id;
}

// A source that is no type of the language. It needs exactly one `Indexed<T>`.
export function askedOf(context: mut<Context>, rows: mut<TypedRows>, source: ExpressionId, reports: mut<Reports>): Asking | null {
    const value: TypedExpression = rows.expressions.at(source);
    const type = value.type;
    const types = context.headers.types();
    const kind = types.kind(type);
    const owner = context.bindings.indexed();
    const seen = owner !== null && kind.same(kindInterface) && types.nominalOwner(type).same(owner);
    const claim = owner === null || seen ? null : claimOf(context, type, owner);
    if (owner === null || (!seen && claim === null)) {
        const site = context.bindings.syntax().span(value.node);
        reports.report(Finding.difference(issueLOOP03, site, null, "Iterable", term(context, type)));
        return null;
    }
    const first = calleeOf(context, type, context.bindings.declarationAt(owner.position + 1), claim);
    const count = asked(context, rows, source, first, reports);
    const site = context.bindings.syntax().span(value.node);
    if (context.exits.active) fail(context, site, reports);
    const second = calleeOf(context, type, context.bindings.declarationAt(owner.position + 2), claim);
    const at = asked(context, rows, source, second, reports);
    return count === null || at === null ? null : new Asking(count, at);
}
