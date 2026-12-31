import { slotDerefMut, slotIndexMut } from "../../syntax/tokens/operators.js";
import { issueACCESS01, issueFIELD06, issueLOCAL02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { move, is, type mut } from "../../platform/core.js";
import { kindNever, kindUnion } from "../../types/domains/domains.js";
import { subjectScope, subjectType } from "../../types/formation/bounds.js";
import { includes, partition } from "../../types/relations/patterns.js";
import { ownedPassing, readPassing, PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import {
    type ExpressionId,
    Building,
    DirectCall,
    Element,
    ModuleRead,
    Present,
    Projection,
    View,
    Read,
    StaticRead,
    type TypedExpression,
    ValueCall,
    type Meaning,
    ResourceCall,
} from "../rows/expressions.js";
import { Rights } from "../rows/field-rows.js";

const calledPlace = "A call cannot be set. Give its place a name, as in let place: mut<T> = …, and set that name.";
const fixedBorrow =
    "A borrow stays at its place and cannot be set to another one. Write a new const, or a function that calls itself with the next place.";

// What is known about a field of a union can come from another member that has a field with this name.
function possible(context: mut<Context>, row: TypedExpression, fact: TypeId, reports: mut<Reports>): TypeId {
    if (includes(context.headers.types(), row.type, fact)) {
        return fact;
    }
    const site = context.bindings.syntax().span(row.node);
    const split = partition(context.headers.editTypes(), row.type, fact, reports, site);
    return split === null || context.headers.types().kind(split.matched).same(kindNever) ? row.type : split.matched;
}

export function refine(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    const observed = context.flow.atRead(context.headers.types(), rows, id);
    if (observed === null) {
        return id;
    }
    const fact = subjectType(observed);
    const row: TypedExpression = rows.expressions.at(id);
    let result = id;
    if (!fact.same(row.type) && context.headers.types().kind(row.type).same(kindUnion)) {
        const type = possible(context, row, fact, reports);
        if (!type.same(row.type)) {
            const payload = !context.headers.types().kind(type).same(kindUnion);
            const view = new View(id, payload, rights(context, rows, row));
            result = rows.expression(row.node, type, move(view));
        }
    }
    const scope = subjectScope(observed);
    if (scope !== null) {
        rows.places.observe(result, scope);
    }
    return result;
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
    if (is<ModuleRead>(meaning)) {
        return new Rights(meaning.site, readPassing, false, false);
    }
    if (is<Read>(meaning)) {
        const local = rows.locals.at(meaning.local);
        return new Rights(local.site, local.content, local.mutable, local.content.owned());
    }
    if (is<Element>(meaning)) {
        return meaning.rights;
    }
    if (is<Projection>(meaning)) {
        return meaning.rights;
    }
    if (is<View>(meaning)) {
        return meaning.rights;
    }
    if (is<Present>(meaning)) {
        return meaning.access;
    }
    if (is<Building>(meaning)) {
        return new Rights(value.node, ownedPassing, true, false);
    }
    if (is<DirectCall | ValueCall>(meaning)) {
        const mode = context.headers.types().resultBinding(calledSignature(rows, meaning)).access;
        return new Rights(value.node, new PassingMode(mode), mode.mutable(), false);
    }
    if (is<ResourceCall>(meaning) && meaning.operation.effect.lends) {
        const mode = meaning.operation.resultMode();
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
            if (access.writable) {
                return true;
            }
            const parameter = rows.locals.isParameter(place.local);
            const code = parameter || access.content.read() ? issueACCESS01 : issueLOCAL02;
            const advice = !parameter && access.content.read() ? fixedBorrow : null;
            reports.report(Finding.hinted(code, site, syntax.span(access.site), advice));
            return false;
        }
    }
    if (is<DirectCall>(place) && access.writable) {
        const method = context.bindings.operatorMethod(place.target.declaration);
        if (
            method !== null &&
            (method.slot.position === slotIndexMut.position || method.slot.position === slotDerefMut.position)
        ) {
            return true;
        }
    }
    if (is<Projection | Element>(place) && access.writable) {
        return true;
    }
    const related = is<Projection | Element>(place) ? syntax.span(access.site) : null;
    reports.report(Finding.hinted(issueFIELD06, site, related, mayLend(place) && access.writable ? calledPlace : null));
    return false;
}
