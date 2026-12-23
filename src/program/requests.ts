import type { Arena } from "../base/arena.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import { operand } from "../lowering/lower.js";
import { Range } from "../typing/requests.js";
import { ResolvedTargets } from "./targets.js";
import { Id } from "../base/id.js";
import type { InstanceId } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { NodeId } from "../syntax/node.js";
import type { TypedRows } from "../typing/body.js";
import { type ExpressionId, Required, type TypedExpression } from "../typing/expressions.js";
import type { Demand } from "./demand.js";

class Operand implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly site: NodeId;
    readonly row: ExpressionId;
    readonly root: InstanceId;

    constructor(owner: DeclarationId, site: NodeId, row: ExpressionId, root: InstanceId) {
        this.owner = owner;
        this.site = site;
        this.row = row;
        this.root = root;
    }

    lower(headers: mut<Headers>, demand: mut<Demand>, rows: TypedRows, constants: mut<Arena<Constant>>,
        reports: mut<Reports>): Body | null {
        const form = rows.expressions.at(this.row).meaning;
        if (!is<Required>(form)) throw new Error("Missing required operand");
        const range = new Range(rows, form.first, this.row.position);
        if (!range.eligible(demand.bindings.syntax(), rows, this.row, reports)) return null;
        const first = demand.layouts.count();
        if (!demand.references(headers, rows, range, reports)) return null;
        if (!demand.expand(headers, this.owner, first, reports)) return null;
        return operand(rows, form.operand, new ResolvedTargets(headers, demand), constants, reports);
    }
}

// Postorder in the selected rows puts an inner request before its enclosing request.
export class Requests {
    private operands: List<Operand>;
    private readonly first: uint32;

    constructor(first: uint32) {
        this.first = first;
        this.operands = createList<Operand>();
    }

    end(): uint32 { return this.first + rowCount(this.operands); }
    at(position: uint32): Operand { return rowAt(this.operands, position - this.first); }

    collect(this: mut<Requests>, headers: mut<Headers>, group: mut<Demand>, owner: DeclarationId, rows: TypedRows,
        reports: mut<Reports>): boolean {
        if (!rows.hasRequests) return true;
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            const operation = row.meaning;
            if (!is<Required>(operation)) continue;
            const root = group.fragment(headers, owner, row.type, reports);
            if (root === null) return false;
            group.answers.reserve(row.node, this.end());
            appendRow(this.operands, new Operand(owner, row.node, rows.expressionAt(i), root));
        }
        return true;
    }
}
