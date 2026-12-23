import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Table } from "../base/table.js";
import { issueBIND03 } from "../diagnostics/codes.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../platform/list.js";
import { TypeAlias } from "../syntax/declaration.js";
import { typeHeadName, typeNameRole } from "../syntax/leaves.js";
import type { NodeId, Node } from "../syntax/node.js";
import { Identifier } from "../syntax/production.js";
import type { Syntax } from "../syntax/tree.js";
import type { Declaration, DeclarationId, DeclarationList } from "./declaration.js";
import { typeParameters } from "./inputs.js";
import type { Bindings } from "./scopes.js";
import type { DeclaredType } from "./symbol.js";

// Enumerate only the annotations needed to form this declaration. A reference
// inside a body, including a recursive call, is never a dependency here.
class Dependencies {
    readonly id: DeclarationId;
    private readonly parameters: NodeId | null;
    private alias: NodeId | null;
    private parameter: uint32;
    private position: uint32;
    private end: uint32;

    constructor(id: DeclarationId, syntax: Syntax) {
        const definition = syntax.definition(id.position);
        const data = syntax.production(definition);
        this.id = id;
        this.parameters = typeParameters(syntax, definition);
        this.alias = is<TypeAlias>(data) ? data.target.of(definition) : null;
        this.parameter = 0;
        this.position = 0;
        this.end = 0;
    }

    private annotation(this: mut<Dependencies>, bindings: Bindings): NodeId | null {
        const syntax = bindings.syntax();
        const list = this.parameters;
        while (list !== null && this.parameter < syntax.childCount(list)) {
            const bound = bindings.staticBound(syntax.child(list, this.parameter));
            this.parameter += 1;
            if (bound !== null && syntax.childCount(bound) === 2) return syntax.child(bound, 1);
        }
        const target = this.alias;
        this.alias = null;
        return target;
    }

    next(this: mut<Dependencies>, bindings: Bindings): NodeId | null {
        const syntax = bindings.syntax();
        while (true) {
            while (this.position < this.end) {
                const site = new Id<Node>(this.position);
                this.position += 1;
                const data = syntax.production(site);
                if (is<Identifier>(data) && (data.role.same(typeNameRole) || data.role.same(typeHeadName))) return site;
            }
            const root = this.annotation(bindings);
            if (root === null) return null;
            this.position = root.position;
            this.end = syntax.subtreeEnd(root);
        }
    }
}

function needed(syntax: Syntax, definition: NodeId): boolean {
    return is<TypeAlias>(syntax.production(definition)) || typeParameters(syntax, definition) !== null;
}

export function typeOrder(bindings: Bindings, reports: mut<Reports>): DeclarationList | null {
    const syntax = bindings.syntax();
    if (reports.stopped()) return null;
    let order = new IdList<Declaration>();
    // A missing row has not been visited. False means it is on the current path.
    let completed = new Table<Declaration, boolean | null>();
    let path = createList<Dependencies>();
    for (let index: uint32 = 0; index < bindings.count(); index += 1) completed.append(null);
    for (let index: uint32 = 0; index < bindings.count(); index += 1) {
        const id = bindings.declarationAt(index);
        if (completed.at(id) !== null || !needed(syntax, bindings.definition(id))) continue;
        completed.exchange(id, false);
        appendRow(path, new Dependencies(id, syntax));
        while (rowCount(path) !== 0) {
            let frame = popRow(path);
            const site = frame.next(bindings);
            if (site === null) {
                order.append(frame.id);
                completed.exchange(frame.id, true);
                continue;
            }
            if (!reports.admitWork(chargeDependency, 1, syntax.span(site))) return null;
            appendRow(path, move(frame));
            if (bindings.staticInput(site) !== null) continue;
            const binding = bindings.typeTarget(site);
            if (!is<DeclaredType>(binding) || !needed(syntax, binding.site)) continue;
            const target = binding.owner;
            const status: boolean | null = completed.at(target);
            if (status !== null && !status) {
                const first = syntax.span(bindings.nameNode(target));
                if (!reports.report(Finding.plain(issueBIND03, syntax.span(site), first))) return null;
            } else if (status === null) {
                completed.exchange(target, false);
                appendRow(path, new Dependencies(target, syntax));
            }
        }
    }
    return move(order);
}
