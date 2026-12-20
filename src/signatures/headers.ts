import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { TypeList, Types } from "../types/formation.js";
import { Annotations, resolveSignature } from "./annotations.js";

export class Headers {
    private readonly table: Types;
    private readonly callables: Uint32Vector;
    private readonly results: Uint32Vector;
    private readonly annotations: Annotations;

    constructor(types: Types, callables: Uint32Vector, results: Uint32Vector, annotations: Annotations) {
        this.table = types;
        this.callables = callables;
        this.results = results;
        this.annotations = annotations;
    }

    count(): uint32 { return this.callables.count(); }
    types(): Types { return this.table; }
    resolved(id: DeclarationId): boolean { return this.callables.at(id.index()) !== 0; }

    callableType(id: DeclarationId): TypeId {
        const row = this.callables.at(id.index());
        if (row === 0) throw new Error("Invalid signature");
        return new TypeId(row - 1);
    }

    resultType(id: DeclarationId): TypeId { return this.table.resultType(this.callableType(id)); }
    annotation(id: DeclarationId): NodeId { return new NodeId(this.results.at(id.index())); }
    typeAt(node: NodeId): TypeId | null { return this.annotations.get(node); }
}

export function resolveHeaders(syntax: Syntax, bindings: Bindings, reports: mut<Reports>): Headers | null {
    if (reports.stopped()) return null;
    const types = new Types();
    const callables = new Uint32Vector(bindings.count());
    const results = new Uint32Vector(bindings.count());
    const annotations = new Annotations(syntax.count());
    const families = new PairIndex();
    const items = new TypeList();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.functionNode(id);
        results.append(syntax.result(definition).index());
        const callable = resolveSignature(syntax, definition, types, annotations, items, reports);
        if (reports.stopped()) return null;
        if (callable === null) {
            callables.append(0);
            continue;
        }
        const name = bindings.nameNode(id);
        const previous = families.insert(syntax.nameId(name).index(), types.domain(callable), position);
        if (previous !== null) {
            const first = bindings.nameNode(bindings.declarationAt(previous));
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return null;
        }
        callables.append(callable.index() + 1);
    }
    return new Headers(types, callables, results, annotations);
}
