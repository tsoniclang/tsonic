import { issueACCESS01, issueFIELD06, issueLOCAL02 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, type mut } from "../platform/core.js";
import { kindUnion } from "../types/domains.js";
import { ownedPassing, readPassing, PassingMode, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { type ExpressionId, Building, DirectCall, Element, ModuleRead, Payload, Present, Projection, View, Rights, Read,
    StaticRead, type TypedExpression, ValueCall, type Meaning, ResourceCall } from "./expressions.js";

export function refine(context: Context, rows: mut<TypedRows>, id: ExpressionId): ExpressionId {
    const type = context.flow.current(rows, id);
    if (type === null) return id;
    const row: TypedExpression = rows.expressions.at(id);
    if (type.same(row.type) || !context.headers.types().kind(row.type).same(kindUnion)) return id;
    const payload = !context.headers.types().kind(type).same(kindUnion);
    const view = new View(id, payload, rights(context, rows, row));
    return rows.expression(row.node, type, view);
}

export function calledSignature(rows: TypedRows, call: DirectCall | ValueCall): TypeId {
    return is<DirectCall>(call) ? call.target.header.signature : rows.expressions.at(call.callee).type;
}

// A call whose result can be a loan. `rights` says which one.
export function mayLend(meaning: Meaning): boolean {
    return is<DirectCall | ValueCall>(meaning) || (is<ResourceCall>(meaning) && meaning.operation.effect.lends);
}

// A computed result is writable only through a mutable result loan.
export function rights(context: Context, rows: TypedRows, value: TypedExpression): Rights {
    const meaning = value.meaning;
    if (is<ModuleRead>(meaning)) return new Rights(meaning.site, readPassing, false, false);
    if (is<Read>(meaning)) {
        const local = rows.locals.at(meaning.local);
        return new Rights(local.site, local.content, local.mutable, local.content.owned());
    }
    if (is<Element>(meaning)) return meaning.rights;
    if (is<Projection>(meaning)) return meaning.rights;
    if (is<View>(meaning)) return meaning.rights;
    if (is<Payload>(meaning)) return meaning.rights;
    if (is<Present>(meaning)) return meaning.access;
    if (is<Building>(meaning)) return new Rights(value.node, ownedPassing, true, false);
    if (is<DirectCall | ValueCall>(meaning)) {
        const mode = context.headers.types().resultBinding(calledSignature(rows, meaning)).access;
        return new Rights(value.node, new PassingMode(mode), mode.mutable(), false);
    }
    if (is<ResourceCall>(meaning) && meaning.operation.effect.lends) {
        const mode = meaning.operation.inputs.at(0);
        return new Rights(value.node, mode, mode.mutable(), false);
    }
    return new Rights(value.node, ownedPassing, false, false);
}

export function writable(context: Context, rows: TypedRows, left: TypedExpression, reports: mut<Reports>): boolean {
    const syntax = context.bindings.syntax();
    const access = rights(context, rows, left);
    const selected = left.meaning;
    const place = is<View>(selected) ? rows.expressions.at(selected.base).meaning : selected;
    const site = syntax.span(left.node);
    if (is<ModuleRead>(place)) {
        reports.report(Finding.plain(issueLOCAL02, site, syntax.span(place.site)));
        return false;
    }
    if (is<StaticRead>(place)) {
        reports.report(Finding.plain(issueLOCAL02, site, syntax.span(syntax.child(place.site, 0))));
        return false;
    }
    if (is<Read>(place)) {
        const self = rows.locals.self();
        if (self === null || !self.same(place.local)) {
            if (access.writable) return true;
            const parameter = rows.locals.isParameter(place.local);
            const code = parameter || access.content.read() ? issueACCESS01 : issueLOCAL02;
            reports.report(Finding.plain(code, site, syntax.span(access.site)));
            return false;
        }
    }
    if (is<Projection | Element | Payload>(place) && access.writable) return true;
    if (is<Payload>(place)) {
        const resource = syntax.span(rows.expressions.at(place.base).node);
        reports.report(Finding.plain(issueFIELD06, syntax.span(place.rights.site), resource));
        return false;
    }
    const related = is<Projection | Element>(place) ? syntax.span(access.site) : null;
    reports.report(Finding.plain(issueFIELD06, site, related));
    return false;
}
