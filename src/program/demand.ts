import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type borrow, type origins, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/publication.js";
import type { Span } from "../source/span.js";
import type { NodeId } from "../syntax/node.js";
import { kindNominal } from "../types/domains.js";
import type { TypedBody, TypedRows } from "../typing/body.js";
import { DirectCall, type TypedExpression } from "../typing/expressions.js";
import type { Local } from "../typing/locals.js";
import { Layouts } from "./layouts.js";
import { Promises } from "./promises.js";
import type { ProgramRows } from "./program.js";

// One instance per closed declaration. Reserve before checking the body, so recursion uses the same id.
export class Demand {
    private readonly bindings: borrow<Bindings, bindings>;
    layouts: origins<Layouts, bindings>;
    promises: Promises;
    private order: IdList<Declaration>;
    private positions: PairIndex;
    private published: uint32 | null;

    constructor(bindings: Bindings) {
        this.bindings = bindings;
        this.layouts = new Layouts(bindings);
        this.promises = new Promises();
        this.order = new IdList<Declaration>();
        this.positions = new PairIndex();
        this.published = null;
    }

    count(): uint32 { return this.order.count(); }
    at(position: uint32): DeclarationId { return this.order.at(position); }

    close(this: mut<Demand>): uint32 {
        if (this.published !== null) throw new Error("Instance set closed twice");
        const count = this.count();
        this.published = count;
        return count;
    }

    reserve(this: mut<Demand>, declaration: DeclarationId, reports: mut<Reports>): InstanceId | null {
        const previous = this.positions.lookup(declaration.position, 0);
        if (previous !== null) return new Id<InstanceKey>(previous);
        const site = this.span(this.bindings.declaration(declaration).name);
        if (this.published === null && !reports.admitInstance(site)) return null;
        const position = this.order.count();
        this.positions.insert(declaration.position, 0, position);
        this.order.append(declaration);
        return new Id<InstanceKey>(position);
    }

    contracts(this: mut<Demand>, headers: Headers, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const id = this.at(i);
            if (!this.promises.declare(this.bindings, headers, id, reports)) return false;
        }
        return true;
    }

    calls(this: mut<Demand>, headers: Headers, declaration: DeclarationId, body: TypedBody, reports: mut<Reports>): boolean {
        const start = this.layouts.count();
        this.layouts.include(headers, body.result.type);
        const rows: borrow<TypedRows> = body.rows;
        for (let i: uint32 = 0; i < rows.locals.count(); i += 1) {
            this.layouts.include(headers, rows.locals.at(new Id<Local>(i)).type);
        }
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            this.layouts.include(headers, row.type);
            const meaning = row.meaning;
            if (is<DirectCall>(meaning) && this.reserve(meaning.target, reports) === null) return false;
        }
        for (let i = start; i < this.layouts.count(); i += 1) {
            const type = this.layouts.at(i);
            const types = headers.types();
            const owner = types.kind(type).same(kindNominal) ? types.nominalOwner(type) : declaration;
            const site = this.span(this.bindings.nameNode(owner));
            if (!this.layouts.expand(headers, type, site, reports)) return false;
            if (!this.promises.loans.include(this.bindings, headers, type, site, reports)) return false;
            const hook = this.layouts.hook(headers, type);
            if (hook !== null) {
                if (this.promises.loans.count(type) !== 0) this.layouts.markReader(type);
                if (this.reserve(hook, reports) === null) return false;
            }
        }
        this.layouts.propagate();
        return true;
    }

    publish(headers: Headers, rows: mut<ProgramRows>): void {
        for (let i: uint32 = 0; i < this.layouts.count(); i += 1) {
            const type = this.layouts.at(i);
            const hook = this.layouts.hook(headers, type);
            const instance = hook === null ? null : this.instance(hook);
            this.layouts.publish(headers, type, instance, rows);
        }
    }

    instance(declaration: DeclarationId): InstanceId {
        const position = this.positions.lookup(declaration.position, 0);
        if (position === null) throw new Error("Call was not reserved");
        return new Id<InstanceKey>(position);
    }

    span(node: NodeId): Span { return this.bindings.syntax().span(node); }
}
