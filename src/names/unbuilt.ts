import { Id } from "../base/id.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import type { Node, NodeId } from "../syntax/node.js";
import { ModuleConstant, Parameter } from "../syntax/declaration.js";
import { Assignment } from "../syntax/statement.js";
import type { Syntax } from "../syntax/tree.js";
import { hasParts } from "./destructuring.js";
import type { Bindings } from "./scopes.js";

// The patterns that have a grammar and names, but no types yet. Each place has one line. The change that builds one removes its line.
function unbuilt(syntax: Syntax, node: NodeId): NodeId | null {
    const data = syntax.production(node);
    if (is<Parameter>(data)) return data.name.of(node);
    if (is<ModuleConstant>(data)) return data.name.of(node);
    return is<Assignment>(data) ? data.target.of(node) : null;
}

// Refuses the program if it has such a form. No later stage sees one.
export function refuseUnbuilt(bindings: Bindings, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    let found = false;
    let position: uint32 = 0;
    while (position < syntax.count()) {
        const node = new Id<Node>(position);
        position += 1;
        const form = unbuilt(syntax, node);
        if (form === null || !hasParts(syntax, form)) continue;
        found = true;
        position = syntax.subtreeEnd(form);
        if (!reports.report(Finding.unsupported(syntax.span(form), "Parts", "Word"))) return true;
    }
    return found;
}
