import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Span } from "../model/span.js";
import type { mut } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax, SyntaxFile } from "../syntax/tree.js";

export function selectApplication(syntax: Syntax, file: SyntaxFile, bindings: Bindings, headers: Headers,
    reports: mut<Reports>): DeclarationId | null {
    if (reports.stopped()) return null;
    if (!reports.admitWork("selection", 1, syntax.span(file.root()))) return null;
    const name = file.findName("main");
    const id = name === null ? null : bindings.first(name);
    if (id !== null && !headers.resolved(id)) return null;
    if (id !== null && bindings.next(id) !== null) {
        let other = bindings.next(id);
        while (other !== null) {
            if (!reports.admitWork("selection", 1, syntax.span(bindings.nameNode(other)))) return null;
            if (!headers.resolved(other)) return null;
            if (!headers.sameDomain(id, other)) {
                reports.report(Finding.overloadedEntry(syntax.span(bindings.nameNode(other)), syntax.span(bindings.nameNode(id))));
                break;
            }
            other = bindings.next(other);
        }
        return null;
    }
    if (id === null || !bindings.exported(syntax, id)) {
        if (file.parsed.complete()) {
            const end = file.parsed.unit().text().length;
            const span = id === null ? new Span(file.parsed.unit().key(), end, end) : syntax.span(bindings.nameNode(id));
            reports.report(Finding.simple("ENTRY01", span));
        }
        return null;
    }
    const definition = bindings.definition(id);
    const list = syntax.typeParameters(definition);
    if (list !== null) {
        reports.report(Finding.simple("ENTRY05", syntax.span(list)));
        return null;
    }
    if (syntax.parameterCount(definition) !== 0) {
        reports.report(Finding.simple("ENTRY03", syntax.span(syntax.parameter(definition, 0))));
        return null;
    }
    const kind = headers.types().kind(headers.resultType(id));
    if (kind !== "Void") {
        reports.report(Finding.entryResult(syntax.span(headers.annotation(id)), kind));
        return null;
    }
    return id;
}
