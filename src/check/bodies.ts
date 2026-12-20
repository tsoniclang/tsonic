import type { Bindings } from "../binding/scopes.js";
import { Finding, type Reports } from "../model/issues.js";
import { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { checkStatement } from "./expressions.js";
import { type Bodies, BodyBuilder, CheckedBody } from "./operations.js";

export function checkBodies(syntax: Syntax, bindings: Bindings, headers: Headers, reports: mut<Reports>): Bodies | null {
    if (reports.stopped()) return null;
    if (!syntax.admitPass("bodies", reports)) return null;
    const builder = new BodyBuilder(syntax.count());
    let file: uint32 = 0;
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        while (file <= syntax.fileOf(definition).position) {
            builder.module(syntax.file(file).root());
            file += 1;
        }
        if (syntax.kind(definition) === "TypeAlias") {
            builder.alias(syntax, id, definition, bindings.extent(id), headers.resolved(id));
            continue;
        }
        const annotation = headers.annotation(id);
        const scope = bindings.blockScope(id);
        const block = bindings.blockNode(scope);
        builder.begin(syntax, id, definition, annotation, block, bindings.extent(id));
        if (!headers.resolved(id)) {
            builder.complete(id, null);
            continue;
        }
        const result = headers.resultType(id);
        const kind = headers.types().kind(result);
        const count = syntax.childCount(block);
        let valid = true;
        for (let index: uint32 = 0; index < count; index += 1) {
            const statement = syntax.child(block, index);
            if (!checkStatement(syntax, bindings, headers, id, builder, statement, reports)) valid = false;
            if (reports.stopped()) return null;
        }
        const returned = count === 0 ? null : syntax.child(block, 0);
        if (returned === null && kind !== "Void") {
            const bodySpan = syntax.span(block);
            const end = bodySpan.end();
            if (!reports.report(Finding.fallthrough(new Span(bodySpan.key(), end - 1, end), syntax.span(annotation), kind))) return null;
            valid = false;
        }
        builder.complete(id, valid ? new CheckedBody(id, definition, block, scope,
            headers.callableType(id), result, returned) : null);
    }
    while (file < syntax.fileCount()) {
        builder.module(syntax.file(file).root());
        file += 1;
    }
    return builder.finish();
}
