import { Id } from "../base/id.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import type { Production } from "../platform/vocabulary.js";
import { Routine } from "../syntax/declaration.js";
import { sequenceRecord } from "../syntax/declaration-roles.js";
import { RecordLiteral } from "../syntax/expression.js";
import { valueNameRole } from "../syntax/leaves.js";
import type { Node, NodeId } from "../syntax/node.js";
import { Parts } from "../syntax/parts.js";
import { Identifier } from "../syntax/production.js";
import { CaseTest } from "../syntax/statement.js";
import { TypeSequence } from "../syntax/type-syntax.js";
import { CoreDeclaration } from "./core.js";
import type { Bindings } from "./scopes.js";

// The forms that have a grammar and names, but no types yet. Each has one line. The change that builds a form removes its line.
function unbuilt(bindings: Bindings, node: NodeId): Production | null {
    const data = bindings.syntax().production(node);
    if (is<TypeSequence>(data)) return data.role.same(sequenceRecord) && !bindings.originTerm(node) ? "RecordType" : null;
    if (is<RecordLiteral>(data)) return "Record";
    if (is<Parts>(data)) return "Parts";
    if (is<CaseTest>(data)) return data.shape ? "ShapeTest" : null;
    if (is<Routine>(data)) return data.result === null ? "Result" : null;
    if (!is<Identifier>(data) || !data.role.same(valueNameRole)) return null;
    const value = bindings.value(node);
    return is<CoreDeclaration>(value) && value.isShapeOperation() ? "ShapeTest" : null;
}

// Refuses the program if it has such a form. No later stage sees one.
export function refuseUnbuilt(bindings: Bindings, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    let found = false;
    let position: uint32 = 0;
    while (position < syntax.count()) {
        const node = new Id<Node>(position);
        position += 1;
        const form = unbuilt(bindings, node);
        if (form === null) continue;
        found = true;
        const data = syntax.production(node);
        let place = node;
        if (is<Routine>(data)) place = data.name.of(node);
        else position = syntax.subtreeEnd(node);
        if (!reports.report(Finding.unsupported(syntax.span(place), form, "Word"))) return true;
    }
    return found;
}
