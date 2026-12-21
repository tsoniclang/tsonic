import type { Bindings } from "../binding/scopes.js";
import type { NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut } from "../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { incomingPath, Loans, Support } from "./loans.js";
import type { Place } from "./places.js";

// Input places name the original dependencies of the caller. A move
// changes their position in the local owner, never that identity.
export function bindInput(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, source: NodeId, storage: TypeId, reports: mut<Reports>): boolean {
    const profile = builder.releases.profile(syntax, bindings, headers, builder, storage, source, reports);
    if (profile === null) return false;
    if (!profile.borrows && !profile.possible) return true;
    const site = syntax.span(source);
    const types = headers.types();
    const places = writes.places();
    let pending = createList<Place>();
    let origins = createList<Support>();
    appendRow(pending, places.root(source, storage, null));
    while (rowCount(pending) !== 0) {
        const place = popRow(pending);
        if (!reports.admitWork("access", 1, site)) return false;
        const field = place.field;
        const loan = field !== null && headers.loanAccess(bindings, syntax.fieldType(bindings.definition(field))) !== "Value";
        if (loan || types.kind(place.storage) !== "Nominal") {
            if (!reports.admitWork("access", place.depth, site)) return false;
            appendRow(origins, new Support(place, source, true, false, incomingPath(place), false));
            continue;
        }
        const owner = types.nominalOwner(place.storage);
        if (bindings.decorator(owner)?.kind === "ReferenceDecorator") continue;
        const limit = bindings.count();
        for (let next = owner.index() + 1; next < limit && syntax.containingDeclaration(next) === owner.index(); next += 1) {
            if (!reports.admitWork("access", 1, site)) return false;
            const member = syntax.definition(next);
            if (syntax.kind(member) !== "Field") continue;
            const declared = headers.typeAt(member);
            if (declared === null) return false;
            const actual = builder.substitutions.member(types, place.storage, declared, reports, site);
            if (actual === null) return false;
            if (headers.loanAccess(bindings, syntax.fieldType(member)) === "Value") {
                const part = builder.releases.profile(syntax, bindings, headers, builder, actual, source, reports);
                if (part === null) return false;
                if (!part.borrows && !part.possible) continue;
            }
            appendRow(pending, places.project(place, bindings.declarationAt(next), actual));
        }
    }
    if (rowCount(origins) !== 0) (writes.loans ??= new Loans()).bind(writes, source, "Read", origins, source);
    return true;
}
