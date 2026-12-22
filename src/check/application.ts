import { is, type mut, type uint32 } from "../platform/core.js";
import { type Family } from "../names/symbol.js";
import { legacyKind, legacyParameter, legacyParameterCount, legacyTypeParameters, formExternalFunction } from "../syntax/legacy.js";
import { typeName } from "../types/type-names.js";
import { chargeSelection } from "../diagnostics/dimensions.js";
import { issueENTRY01, issueENTRY02, issueENTRY03, issueENTRY04, issueENTRY05 } from "../diagnostics/codes.js";
import { kindVoid } from "../types/domains.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Span } from "../source/span.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { SyntaxFile } from "../syntax/file.js";

export function selectApplication(syntax: Syntax, file: SyntaxFile, bindings: Bindings, headers: Headers,
    reports: mut<Reports>): DeclarationId | null {
    if (reports.stopped()) return null;
    if (!reports.admitWork(chargeSelection, 1, syntax.span(file.root()))) return null;
    const name = file.findName("main");
    if (name !== null && bindings.broken(name, true)) return null;
    const value = name === null ? null : bindings.exportedValue(name);
    const exported = is<Family>(value) ? value : null;
    const local = name === null ? null : bindings.family(name);
    const candidates = local ?? exported;
    const id = candidates === null ? null : candidates.first;
    if (id !== null && !headers.resolved(syntax, id)) return null;
    if (id !== null && candidates !== null && candidates.count() > 1) {
        for (let slot: uint32 = 1; slot < candidates.count(); slot += 1) {
            const other = bindings.overload(candidates, slot);
            if (!reports.admitWork(chargeSelection, 1, syntax.span(bindings.nameNode(other)))) return null;
            if (!headers.resolved(syntax, other)) return null;
            if (!headers.sameDomain(id, other)) {
                reports.report(Finding.plain(issueENTRY04,
                    syntax.span(bindings.nameNode(other)), syntax.span(bindings.nameNode(id))));
                break;
            }
        }
        return null;
    }
    if (id !== null && exported !== null && exported.first.position !== id.position) {
        const other = syntax.span(bindings.nameNode(exported.first));
        reports.report(Finding.plain(issueENTRY04, other, syntax.span(bindings.nameNode(id))));
        return null;
    }
    if (id === null || exported === null || legacyKind(syntax, bindings.definition(id)).same(formExternalFunction)) {
        if (file.parsed.complete()) {
            const end = file.parsed.unit().text().length;
            const span = id === null ? new Span(file.parsed.unit().key(), end, end) : syntax.span(bindings.nameNode(id));
            reports.report(Finding.plain(issueENTRY01, span, null));
        }
        return null;
    }
    const definition = bindings.definition(id);
    const list = legacyTypeParameters(syntax, definition);
    if (list !== null) {
        reports.report(Finding.plain(issueENTRY05, syntax.span(list), null));
        return null;
    }
    if (legacyParameterCount(syntax, definition) !== 0) {
        reports.report(Finding.plain(issueENTRY03, syntax.span(legacyParameter(syntax, definition, 0)), null));
        return null;
    }
    const kind = headers.types().kind(headers.resultType(syntax, id));
    if (!kind.same(kindVoid)) {
        reports.report(Finding.difference(issueENTRY02, syntax.span(headers.annotation(syntax, id)),
            null, "Void", typeName(kind)));
        return null;
    }
    return id;
}
