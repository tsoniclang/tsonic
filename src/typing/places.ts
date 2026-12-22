import { issueACCESS01, issueFIELD06, issueLOCAL02 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, type mut } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import { ownedPassing, PassingMode } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { Building, DirectCall, Projection, Rights, Read, type TypedExpression } from "./expressions.js";

// A computed result is writable only through a mutable result loan.
export function rights(context: Context, rows: TypedRows, value: TypedExpression): Rights {
    const meaning = value.meaning;
    if (is<Read>(meaning)) {
        const local = rows.locals.at(meaning.local);
        return new Rights(local.site, local.content, local.mutable, local.content.owned());
    }
    if (is<Projection>(meaning)) return meaning.rights;
    if (is<Building>(meaning)) return new Rights(value.node, ownedPassing, true, false);
    if (is<DirectCall>(meaning)) {
        const header = context.headers.at(meaning.target);
        if (!is<CallableHeader>(header)) throw new Error("Missing call signature");
        const mode = context.headers.types().resultBinding(header.signature).access;
        return new Rights(value.node, new PassingMode(mode), mode.mutable(), false);
    }
    return new Rights(value.node, ownedPassing, false, false);
}

export function writable(context: Context, rows: TypedRows, left: TypedExpression, reports: mut<Reports>): boolean {
    const syntax = context.bindings.syntax();
    const access = rights(context, rows, left);
    const place = left.meaning;
    const site = syntax.span(left.node);
    if (is<Read>(place)) {
        const self = rows.locals.self();
        if (self === null || !self.same(place.local)) {
            if (access.writable) return true;
            const parameter = place.local.position < rows.locals.parameterCount();
            const code = parameter || !access.content.owned() ? issueACCESS01 : issueLOCAL02;
            reports.report(Finding.plain(code, site, syntax.span(access.site)));
            return false;
        }
    }
    if (is<Projection>(place) && access.writable) return true;
    const related = is<Projection>(place) ? syntax.span(access.site) : null;
    reports.report(Finding.plain(issueFIELD06, site, related));
    return false;
}
