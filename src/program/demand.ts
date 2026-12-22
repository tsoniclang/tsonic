import { Table } from "../base/table.js";
import { Id } from "../base/id.js";
import { type InstanceId, InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import { Keys } from "../instances/keys.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type borrow, type origins, type mut, type uint32 } from "../platform/core.js";
import type { CallableHeader, Headers } from "../signatures/publication.js";
import type { Span } from "../source/span.js";
import type { NodeId } from "../syntax/node.js";
import { kindNominal } from "../types/domains.js";
import { noArguments } from "../types/type-rows.js";
import type { TypedBody, TypedRows } from "../typing/body.js";
import { DirectCall, type TypedExpression } from "../typing/expressions.js";
import type { Local } from "../typing/locals.js";
import { declaredOwner, Selected } from "../typing/targets.js";
import { signature } from "./applications.js";
import { Layouts } from "./layouts.js";
import type { ProgramRows } from "./program.js";
import { Promises } from "./promises.js";

function selectedKey(target: Selected): InstanceKey {
    return new InstanceKey(target.declaration, target.owner, target.actuals);
}

// One instance per closed application. Reserve before checking the body, so recursion uses the same id.
export class Demand {
    readonly bindings: borrow<Bindings, bindings>;
    layouts: origins<Layouts, bindings>;
    promises: Promises;
    private readonly symbolic: boolean;
    private keys: Keys;
    private signatures: Table<InstanceKey, CallableHeader>;
    private published: uint32 | null;

    constructor(bindings: Bindings, symbolic: boolean) {
        this.symbolic = symbolic;
        this.bindings = bindings;
        this.layouts = new Layouts(bindings);
        this.promises = new Promises();
        this.keys = new Keys();
        this.signatures = new Table<InstanceKey, CallableHeader>();
        this.published = null;
    }

    count(): uint32 { return this.keys.count(); }
    at(position: uint32): DeclarationId { return this.keys.at(position).declaration; }

    key(position: uint32): InstanceKey { return this.keys.at(position); }

    selected(position: uint32): Selected {
        const key = this.key(position);
        const header = this.signatures.at(new Id<InstanceKey>(position));
        return new Selected(key.declaration, key.owner, key.actuals, header);
    }

    close(this: mut<Demand>): uint32 {
        if (this.published !== null) throw new Error("Instance set closed twice");
        const count = this.count();
        this.published = count;
        return count;
    }

    reserveDefinition(this: mut<Demand>, headers: Headers, declaration: DeclarationId,
        reports: mut<Reports>): InstanceId | null {
        const owner = declaredOwner(this.bindings, headers, declaration);
        const key = new InstanceKey(declaration, owner, noArguments);
        // Private ordinary definitions are checked once regardless of reachability.
        return this.published === null ? this.reserve(key, reports) : this.keys.intern(key);
    }

    reserve(this: mut<Demand>, key: InstanceKey, reports: mut<Reports>): InstanceId | null {
        const previous = this.keys.lookup(key);
        if (previous !== null) return previous;
        const site = this.span(this.bindings.declaration(key.declaration).name);
        // A private definition can still request an unbounded family of applications.
        if (!this.symbolic && !reports.admitInstance(site)) return null;
        return this.keys.intern(key);
    }

    contracts(this: mut<Demand>, headers: mut<Headers>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const key = this.key(i);
            const site = this.span(this.bindings.nameNode(key.declaration));
            const header = signature(headers, key, site, reports);
            if (header === null) return false;
            this.signatures.append(header);
            const target = this.selected(i);
            if (!this.promises.declare(this.bindings, headers, target, reports)) return false;
        }
        return true;
    }

    calls(this: mut<Demand>, headers: mut<Headers>, declaration: DeclarationId, body: TypedBody, reports: mut<Reports>): boolean {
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
            if (is<DirectCall>(meaning) && this.reserve(selectedKey(meaning.target), reports) === null) return false;
        }
        return this.expand(headers, declaration, start, reports);
    }

    expand(this: mut<Demand>, headers: mut<Headers>, declaration: DeclarationId, start: uint32,
        reports: mut<Reports>): boolean {
        for (let i = start; i < this.layouts.count(); i += 1) {
            const type = this.layouts.at(i);
            const nominal = headers.types().kind(type).same(kindNominal);
            const owner = nominal ? headers.types().nominalOwner(type) : declaration;
            const site = this.span(this.bindings.nameNode(owner));
            if (!this.layouts.expand(headers, type, site, reports)) return false;
            if (!this.promises.loans.include(this.bindings, headers, type, site, reports)) return false;
            const hook = this.layouts.hook(headers, type);
            if (hook !== null) {
                if (this.promises.loans.count(type) !== 0) this.layouts.markReader(type);
                if (this.reserve(new InstanceKey(hook, type, noArguments), reports) === null) return false;
            }
        }
        this.layouts.propagate();
        return true;
    }

    publish(headers: Headers, rows: mut<ProgramRows>): void {
        for (let i: uint32 = 0; i < this.layouts.count(); i += 1) {
            const type = this.layouts.at(i);
            const hook = this.layouts.hook(headers, type);
            const instance = hook === null ? null : this.required(new InstanceKey(hook, type, noArguments));
            this.layouts.publish(headers, type, instance, rows);
        }
    }

    instance(target: Selected): InstanceId { return this.required(selectedKey(target)); }

    private required(key: InstanceKey): InstanceId {
        const instance = this.keys.lookup(key);
        if (instance === null) throw new Error("Call was not reserved");
        return instance;
    }

    span(node: NodeId): Span { return this.bindings.syntax().span(node); }
}
