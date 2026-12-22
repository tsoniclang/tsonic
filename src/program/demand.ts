import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Targets } from "../lowering/frame.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type borrow, type origins, type mut, type uint32 } from "../platform/core.js";
import { CallableHeader, type Headers } from "../signatures/publication.js";
import type { Span } from "../source/span.js";
import type { NodeId } from "../syntax/node.js";
import type { Kind } from "../types/domains.js";
import { PassingMode, type TypeId } from "../types/type-rows.js";
import type { TypedBody, TypedRows } from "../typing/body.js";
import { DirectCall, type TypedExpression } from "../typing/expressions.js";
import type { Local } from "../typing/locals.js";
import { Layouts } from "./layouts.js";
import { Promises } from "./promises.js";
import type { ProgramRows } from "./program.js";

// One instance per closed declaration. Reserve before checking the body, so recursion uses the same id.
export class Demand implements Targets {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly headers: borrow<Headers, headers>;
    layouts: origins<Layouts, bindings | headers>;
    promises: Promises;
    private order: IdList<Declaration>;
    private positions: PairIndex;
    private published: uint32 | null;

    constructor(bindings: Bindings, headers: Headers) {
        this.bindings = bindings;
        this.headers = headers;
        this.layouts = new Layouts(bindings, headers);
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
        if (!this.promises.declare(this.bindings, this.headers, declaration, reports)) return null;
        const position = this.order.count();
        this.positions.insert(declaration.position, 0, position);
        this.order.append(declaration);
        return new Id<InstanceKey>(position);
    }

    calls(this: mut<Demand>, body: TypedBody, reports: mut<Reports>): boolean {
        const start = this.layouts.count();
        this.layouts.include(body.result.type);
        const rows: borrow<TypedRows> = body.rows;
        for (let i: uint32 = 0; i < rows.locals.count(); i += 1) {
            this.layouts.include(rows.locals.at(new Id<Local>(i)).type);
        }
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            this.layouts.include(row.type);
            const meaning = row.meaning;
            if (is<DirectCall>(meaning) && this.reserve(meaning.target, reports) === null) return false;
        }
        for (let i = start; i < this.layouts.count(); i += 1) {
            const type = this.layouts.at(i);
            if (!this.layouts.expand(type, reports)) return false;
            const owner = this.headers.types().nominalOwner(type);
            const site = this.span(this.bindings.nameNode(owner));
            if (!this.promises.loans.include(this.bindings, this.headers, type, site, reports)) return false;
            const hook = this.layouts.hook(type);
            if (hook !== null && this.reserve(hook, reports) === null) return false;
        }
        this.layouts.propagate();
        return true;
    }

    publish(rows: mut<ProgramRows>): void {
        for (let i: uint32 = 0; i < this.layouts.count(); i += 1) {
            const type = this.layouts.at(i);
            const hook = this.layouts.hook(type);
            const instance = hook === null ? null : this.instance(hook);
            this.layouts.publish(type, instance, rows);
        }
    }

    instance(declaration: DeclarationId): InstanceId {
        const position = this.positions.lookup(declaration.position, 0);
        if (position === null) throw new Error("Call was not reserved");
        return new Id<InstanceKey>(position);
    }

    access(declaration: DeclarationId, position: uint32): PassingMode {
        const header = this.headers.at(declaration);
        if (!is<CallableHeader>(header)) throw new Error("No callable signature for target");
        const mode = header.receiver;
        if (mode !== null && position === 0) return mode;
        const index = mode === null ? position : position - 1;
        return this.headers.types().parameterAccess(header.signature, index);
    }

    resultAccess(declaration: DeclarationId): PassingMode {
        const header = this.headers.at(declaration);
        if (!is<CallableHeader>(header)) throw new Error("Missing callable result");
        return new PassingMode(this.headers.types().resultBinding(header.signature).access);
    }

    kind(type: TypeId): Kind { return this.headers.types().kind(type); }
    span(node: NodeId): Span { return this.bindings.syntax().span(node); }
}
