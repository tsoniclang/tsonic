import type { Arena } from "../base/arena.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import { Arrows } from "../lowering/closures.js";
import { Fragment } from "../lowering/required.js";
import { gather, operand } from "../lowering/lower.js";
import { Range } from "../typing/requests.js";
import { ResolvedTargets } from "./targets.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { Span } from "../source/span.js";
import type { TypeId } from "../types/type-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { TypedRows } from "../typing/body.js";
import { DirectCall, type ExpressionId, Required, type TypedExpression, ValueCall } from "../typing/expressions.js";
import type { Demand } from "./demand.js";

export class Applied implements ImplicitlyCopyable {
    readonly key: InstanceKey;
    readonly first: uint32;
    readonly site: Span;

    constructor(key: InstanceKey, site: Span, first: uint32) {
        this.first = first;
        this.key = key;
        this.site = site;
    }

    attach(before: uint32, reports: mut<Reports>): boolean {
        if (reports.stopped()) return false;
        let sites = createList<Span>();
        appendRow(sites, this.site);
        return reports.attachRequests(before, move(sites));
    }
}

export class Operand implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly site: NodeId;
    readonly row: ExpressionId;
    readonly root: InstanceId;
    readonly application: Applied | null;

    constructor(owner: DeclarationId, site: NodeId, row: ExpressionId, root: InstanceId, application: Applied | null) {
        this.application = application;
        this.owner = owner;
        this.site = site;
        this.row = row;
        this.root = root;
    }

    lower(headers: mut<Headers>, demand: mut<Demand>, rows: TypedRows, constants: mut<Arena<Constant>>,
        reports: mut<Reports>): List<Body> | null {
        const form = rows.expressions.at(this.row).meaning;
        if (!is<Required>(form)) throw new Error("Missing required operand");
        const range = new Range(rows, form.first, this.row.position);
        if (!range.eligible(demand.bindings.syntax(), rows, this.row, reports)) return null;
        const first = demand.layouts.count();
        if (!demand.references(headers, rows, range, reports)) return null;
        if (!demand.expand(headers, this.owner, first, reports)) return null;
        let arrows = new Arrows(demand.arrows.count());
        gather(rows, range, arrows);
        const fragment = new Fragment(rows, range, form.operand);
        const code = operand(fragment, arrows, new ResolvedTargets(headers, demand), constants, reports);
        demand.arrows.append(arrows);
        return move(code);
    }
}

// Postorder in the selected rows puts an inner request before its enclosing request.
export class Requests {
    private operands: List<Operand>;
    private callers: PairIndex;
    private readonly first: uint32;

    constructor(first: uint32) {
        this.first = first;
        this.operands = createList<Operand>();
        this.callers = new PairIndex();
    }

    end(): uint32 { return this.first + rowCount(this.operands); }
    at(position: uint32): Operand { return rowAt(this.operands, position - this.first); }

    // A prohibited argument can stop its call before the machine enters the callee.
    private inputs(this: mut<Requests>, rows: TypedRows, site: NodeId, first: uint32, count: uint32): void {
        for (let i: uint32 = 0; i < count; i += 1) {
            const argument = rows.expressions.at(rows.argument(first, i));
            this.callers.insert(argument.node.position, 0, site.position);
        }
    }

    caller(site: NodeId): NodeId | null {
        const position = this.callers.lookup(site.position, 0);
        return position === null ? null : new Id<Node>(position);
    }

    applied(this: mut<Requests>, group: mut<Demand>, owner: Applied, node: NodeId, id: ExpressionId, type: TypeId): void {
        const root = group.reserveFragment(owner.key, type, owner.site);
        group.answers.reserve(node, this.end(), root, owner.key);
        appendRow(this.operands, new Operand(owner.key.declaration, node, id, root, owner));
    }

    collect(this: mut<Requests>, group: mut<Demand>, owner: DeclarationId, rows: TypedRows): void {
        if (!rows.hasRequests) return;
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            const operation = row.meaning;
            if (is<DirectCall>(operation)) this.inputs(rows, row.node, operation.first, operation.count);
            if (is<ValueCall>(operation)) this.inputs(rows, row.node, operation.first, operation.count);
            if (!is<Required>(operation)) continue;
            const root = group.fragment(owner, row.type);
            group.answers.reserve(row.node, this.end(), root, null);
            appendRow(this.operands, new Operand(owner, row.node, rows.expressionAt(i), root, null));
        }
    }
}
