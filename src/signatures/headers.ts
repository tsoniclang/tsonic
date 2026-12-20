import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { Types } from "../types/formation.js";

export class Headers {
    private readonly table: Types;
    private readonly callables: Uint32Vector;
    private readonly annotations: Uint32Vector;

    constructor(types: Types, callables: Uint32Vector, annotations: Uint32Vector) {
        this.table = types;
        this.callables = callables;
        this.annotations = annotations;
    }

    count(): uint32 { return this.callables.count(); }
    types(): Types { return this.table; }
    callableType(id: DeclarationId): TypeId { return new TypeId(this.callables.at(id.index())); }
    resultType(id: DeclarationId): TypeId { return this.table.resultType(this.callableType(id)); }
    annotation(id: DeclarationId): NodeId { return new NodeId(this.annotations.at(id.index())); }
}

export function resolveHeaders(syntax: Syntax, bindings: Bindings, reports: mut<Reports>): Headers | null {
    if (reports.stopped()) return null;
    const types = new Types();
    const callables = new Uint32Vector(bindings.count());
    const annotations = new Uint32Vector(bindings.count());
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const annotation = syntax.child(bindings.functionNode(id), 1);
        let type = annotation;
        while (syntax.kind(type) === "GroupedType") type = syntax.child(type, 0);
        const kind = syntax.kind(type);
        if (kind !== "VoidType" && kind !== "BooleanType") throw new Error("Invalid result annotation");
        const result = types.primitive(kind === "VoidType" ? "Void" : "Boolean");
        callables.append(types.callable(result).index());
        annotations.append(annotation.index());
    }
    return new Headers(types, callables, annotations);
}
