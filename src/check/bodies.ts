import type { Bindings } from "../binding/scopes.js";
import { NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { LocalFlow } from "./locals.js";
import { Initialization } from "./members.js";
import { checkStatement } from "./expressions.js";
import { type Bodies, BodyBuilder, CheckedBody, type ExitKind } from "./operations.js";

export function checkBodies(syntax: Syntax, bindings: Bindings, headers: Headers, reports: mut<Reports>): Bodies | null {
    if (reports.stopped()) return null;
    if (!syntax.admitPass("bodies", reports)) return null;
    const builder = new BodyBuilder(syntax.count());
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        builder.outsideDeclarations(definition.index());
        const constructor = syntax.kind(definition) === "Constructor";
        if (syntax.kind(definition) === "Class" && bindings.initializer(id) === null) {
            new Initialization(id).complete(syntax, bindings, bindings.nameNode(id), reports);
            if (reports.stopped()) return null;
        }
        if (syntax.kind(definition) === "Class" || syntax.kind(definition) === "Field" || syntax.kind(definition) === "TypeAlias") {
            builder.typeDeclaration(syntax, id, definition, bindings.extent(id), headers.resolved(id));
            continue;
        }
        const annotation = constructor ? null : headers.annotation(id);
        const scope = bindings.blockScope(id);
        const block = bindings.blockNode(scope);
        builder.begin(syntax, id, definition, annotation, block, bindings.extent(id));
        if (!headers.resolved(id)) {
            builder.complete(id, null);
            continue;
        }
        const parent = bindings.parent(id);
        const initialization = constructor && parent !== null ? new Initialization(parent) : null;
        const result = headers.resultType(id);
        const kind = headers.types().kind(result);
        const end = bindings.extent(id);
        const locals = new LocalFlow();
        let valid = true;
        let exit: ExitKind = "Normal";
        let source = block;
        for (let index = block.index() + 1; index < end;) {
            const statement = new NodeId(index);
            if (syntax.kind(statement) === "Block") {
                index += 1;
                continue;
            }
            index = syntax.subtreeEnd(statement);
            const completion = checkStatement(syntax, bindings, headers, id, builder, statement, locals, initialization, reports);
            if (reports.stopped()) return null;
            if (completion === null) valid = false;
            const terminator = completion ?? (syntax.kind(statement) === "Return" ? "Return" : "Normal");
            if (exit === "Normal" && terminator === "Return" && initialization !== null) {
                if (!initialization.complete(syntax, bindings, statement, reports)) valid = false;
                if (reports.stopped()) return null;
            }
            if (exit === "Normal" && terminator !== "Normal") {
                exit = terminator;
                source = statement;
            }
        }
        if (exit === "Normal" && initialization !== null) {
            if (!initialization.complete(syntax, bindings, block, reports)) valid = false;
            if (reports.stopped()) return null;
        }
        if (exit === "Normal" && kind !== "Void") {
            const bodySpan = syntax.span(block);
            const end = bodySpan.end();
            if (!reports.report(Finding.fallthrough(new Span(bodySpan.key(), end - 1, end), syntax.span(annotation ?? definition), kind))) return null;
            valid = false;
        }
        builder.complete(id, valid ? new CheckedBody(id, definition, block, scope,
            headers.callableType(id), result, exit, source) : null);
    }
    builder.outsideDeclarations(syntax.count());
    return builder.finish();
}
