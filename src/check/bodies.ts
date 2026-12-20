import type { Bindings } from "../binding/scopes.js";
import { Finding, type Reports } from "../model/issues.js";
import { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type Bodies, BodyBuilder, CheckedBody } from "./operations.js";

export function checkBodies(syntax: Syntax, bindings: Bindings, headers: Headers, reports: mut<Reports>): Bodies | null {
    if (reports.stopped()) return null;
    if (!reports.admitWork("bodies", syntax.count(), syntax.span(syntax.root()))) return null;
    const builder = new BodyBuilder(syntax.count());
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        if (syntax.kind(definition) === "TypeAlias") {
            builder.alias(syntax, id, definition, bindings.extent(id, syntax), headers.resolved(id));
            continue;
        }
        const name = bindings.nameNode(id);
        const annotation = headers.annotation(id);
        const scope = bindings.blockScope(id);
        const block = bindings.blockNode(scope);
        if (!headers.resolved(id)) {
            builder.append(syntax, id, definition, name, annotation, block, null);
            continue;
        }
        if (syntax.kind(block) !== "Block" || syntax.childCount(block) !== 0) {
            throw new Error("Expected an empty block");
        }
        const result = headers.resultType(id);
        const kind = headers.types().kind(result);
        if (kind === "Void") {
            const checked = new CheckedBody(id, definition, block, scope, headers.callableType(id), result);
            builder.append(syntax, id, definition, name, annotation, block, checked);
        } else {
            const end = syntax.span(block).end();
            if (!reports.report(Finding.fallthrough(new Span(end - 1, end), syntax.span(annotation), kind))) return null;
            builder.append(syntax, id, definition, name, annotation, block, null);
        }
    }
    return builder.finish();
}
