import { legacyFieldType, legacyKind, formField } from "../syntax/legacy.js";
import { chargeAccess } from "../diagnostics/dimensions.js";
import { kindNominal } from "../types/domains.js";
import type { Bindings } from "../names/scopes.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import { move, type mut } from "../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { Loans, incomingPath, Support } from "./loans.js";
import type { Place } from "./places.js";

// Input places name the original dependencies of the caller. A move
// changes their position in the local owner, never that identity.
export function bindInput(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, source: NodeId, storage: TypeId, reports: mut<Reports>): boolean {
    const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, storage, source, reports);
    if (profile === null) return false;
    if (!profile.canCarry()) return true;
    const site = syntax.span(source);
    let places = writes.places();
    let pending = createList<Place>();
    let origins = createList<Support>();
    appendRow(pending, places.root(source, storage));
    while (rowCount(pending) !== 0) {
        const place = popRow(pending);
        if (!reports.admitWork(chargeAccess, 1, site)) return false;
        const field = place.field;
        const loan = field !== null && !headers.loanAccess(bindings, legacyFieldType(syntax, bindings.definition(field))).value();
        if (loan || !headers.types().kind(place.storage).same(kindNominal)) {
            if (!reports.admitWork(chargeAccess, place.depth, site)) return false;
            appendRow(origins, new Support(place, source, true, false, incomingPath(places, place), false));
            continue;
        }
        const owner = headers.types().nominalOwner(place.storage);
        if (bindings.hasReferenceDecorator(owner)) continue;
        const limit = bindings.count();
        for (let next = owner.position + 1; next < limit && syntax.belongsTo(next, owner.position); next += 1) {
            if (!reports.admitWork(chargeAccess, 1, site)) return false;
            const member = syntax.definition(next);
            if (!legacyKind(syntax, member).same(formField)) continue;
            const declared = headers.typeAt(member);
            if (declared === null) return false;
            const actual = builder.substitutions.member(headers.editTypes(), place.storage, declared, reports, site);
            if (actual === null) return false;
            if (headers.loanAccess(bindings, legacyFieldType(syntax, member)).value()) {
                const part = builder.releases.profile(syntax, bindings, headers, builder.substitutions, actual, source, reports);
                if (part === null) return false;
                if (!part.canCarry()) continue;
            }
            appendRow(pending, places.project(place, bindings.declarationAt(next), actual));
        }
    }
    if (rowCount(origins) !== 0) Loans.bind(writes, source, false, move(origins), source);
    return true;
}
