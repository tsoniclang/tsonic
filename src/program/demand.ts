import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Targets } from "../lowering/frame.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type borrow, type mut, type uint32 } from "../platform/core.js";
import { CallableHeader, type Headers } from "../signatures/publication.js";
import type { Span } from "../source/span.js";
import type { NodeId } from "../syntax/node.js";
import type { Kind } from "../types/domains.js";
import { PassingMode, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "../typing/body.js";
import { DirectCall, type TypedExpression } from "../typing/expressions.js";

// One closed instance per scalar function. Reserve before checking the body, so recursion uses the same id.
export class Demand implements Targets {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly headers: borrow<Headers, headers>;
    private order: IdList<Declaration>;
    private positions: PairIndex;
    private published: uint32 | null;

    constructor(bindings: Bindings, headers: Headers) {
        this.bindings = bindings;
        this.headers = headers;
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

    calls(this: mut<Demand>, rows: TypedRows, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const meaning = rows.expressions.at(new Id<TypedExpression>(i)).meaning;
            if (is<DirectCall>(meaning) && this.reserve(meaning.target, reports) === null) return false;
        }
        return true;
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
