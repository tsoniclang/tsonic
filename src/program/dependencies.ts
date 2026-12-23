import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueCONST02 } from "../diagnostics/codes.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { NeedHeader, Prerequisite } from "../signatures/inputs.js";
import type { Span } from "../source/span.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import type { TypedRows } from "../typing/body.js";
import { DirectCall, FunctionReference } from "../typing/expressions.js";

export class Helper implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly id: DeclarationId;

    constructor(site: NodeId, id: DeclarationId) {
        this.site = site;
        this.id = id;
    }
}

export type Step = Prerequisite | Helper;

export function siteOf(step: Step): NodeId {
    if (is<Helper>(step)) return step.site;
    if (is<NeedHeader>(step)) return step.site;
    return step.site;
}

// The work list can also have siblings that have not been entered.
export class Path {
    private depths: PairIndex;
    private sites: IdList<Node>;

    constructor() {
        this.depths = new PairIndex();
        this.sites = new IdList<Node>();
    }

    count(): uint32 { return this.sites.count(); }

    enter(this: mut<Path>, depth: uint32, site: NodeId): boolean {
        if (this.depths.insert(depth, 0, this.sites.count()) !== null) return false;
        this.sites.append(site);
        return true;
    }

    leave(this: mut<Path>): void {
        this.depths.pop();
        this.sites.pop();
    }

    cycle(bindings: Bindings, constant: DeclarationId, first: uint32, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const site = syntax.span(bindings.nameNode(constant));
        if (!reports.admitWork(chargeDependency, this.count() - first, site)) return false;
        let rest = createList<Span>();
        for (let index = first + 1; index < this.count(); index += 1) appendRow(rest, syntax.span(this.sites.at(index)));
        reports.report(Finding.traced(issueCONST02, site, syntax.span(this.sites.at(first)), move(rest)));
        return false;
    }
}

// Follow only the declarations chosen by committed calls. A requirement has no body of its own.
export function follow(rows: TypedRows, work: mut<List<Step>>, syntax: Syntax, reports: mut<Reports>): boolean {
    for (let i = rowCount(rows.arrows); i > 0; i -= 1) {
        const arrow = rowAt(rows.arrows, i - 1);
        if (!follow(arrow.rows, work, syntax, reports)) return false;
    }
    for (let i = rows.expressions.count(); i > 0; i -= 1) {
        const row = rows.expressions.at(rows.expressionAt(i - 1));
        const value = row.meaning;
        if (!is<DirectCall | FunctionReference>(value)) continue;
        const target = is<DirectCall>(value) ? value.target : value.target;
        if (target.bound !== null || target.header.external !== null) continue;
        if (!reports.admitWork(chargeDependency, 1, syntax.span(row.node))) return false;
        appendRow<Step>(work, new Helper(row.node, target.declaration));
    }
    return true;
}
