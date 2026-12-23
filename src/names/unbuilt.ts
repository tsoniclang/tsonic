import { Id } from "../base/id.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import type { Production } from "../platform/vocabulary.js";
import type { Node, NodeId } from "../syntax/node.js";
import { Parts } from "../syntax/parts.js";
import type { Syntax } from "../syntax/tree.js";
import type { Bindings } from "./scopes.js";

// The forms that have a grammar and names, but no types yet. Each has one line. The change that builds a form removes its line.
function unbuilt(syntax: Syntax, node: NodeId): Production | null { return is<Parts>(syntax.production(node)) ? "Parts" : null; }

// Refuses the program if it has such a form. No later stage sees one.
export function refuseUnbuilt(bindings: Bindings, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    let found = false;
    let position: uint32 = 0;
    while (position < syntax.count()) {
        const node = new Id<Node>(position);
        position += 1;
        const form = unbuilt(syntax, node);
        if (form === null) continue;
        found = true;
        position = syntax.subtreeEnd(node);
        if (!reports.report(Finding.unsupported(syntax.span(node), form, "Word"))) return true;
    }
    return found;
}
