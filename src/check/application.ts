import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Span } from "../model/span.js";
import type { mut } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";

export function selectApplication(syntax: Syntax, bindings: Bindings, headers: Headers,
    reports: mut<Reports>): DeclarationId | null {
    if (reports.stopped()) return null;
    const name = syntax.findName("main");
    if (name !== null && bindings.duplicated(name)) return null;
    const id = name === null ? null : bindings.first(name);
    if (id === null || !bindings.exported(syntax, id)) {
        if (syntax.complete()) {
            const end = syntax.unit().text().length;
            const span = id === null ? new Span(end, end) : syntax.span(bindings.nameNode(id));
            reports.report(Finding.simple("ENTRY01", span));
        }
        return null;
    }
    if (headers.types().kind(headers.resultType(id)) !== "Void") {
        reports.report(Finding.entryResult(syntax.span(headers.annotation(id))));
        return null;
    }
    return id;
}
