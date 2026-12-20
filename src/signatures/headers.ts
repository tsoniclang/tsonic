import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { Parameters, Types } from "../types/formation.js";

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

function resolveType(syntax: Syntax, annotation: NodeId, types: mut<Types>): TypeId {
    let type = annotation;
    while (syntax.kind(type) === "GroupedType") type = syntax.child(type, 0);
    switch (syntax.kind(type)) {
        case "VoidType": return types.primitive("Void");
        case "BooleanType": return types.primitive("Boolean");
        case "StringType": return types.primitive("String");
        case "NeverType": return types.primitive("Never");
        case "NullType":
        case "UndefinedType": return types.primitive("Absence");
        default: throw new Error("Unexpected type syntax");
    }
}

export function resolveHeaders(syntax: Syntax, bindings: Bindings, reports: mut<Reports>): Headers | null {
    if (reports.stopped()) return null;
    const types = new Types();
    const callables = new Uint32Vector(bindings.count());
    const annotations = new Uint32Vector(bindings.count());
    const families = new PairIndex();
    const parameters = new Parameters();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.functionNode(id);
        parameters.clear();
        for (let slot: uint32 = 0; slot < syntax.parameterCount(definition); slot += 1) {
            const node = syntax.child(syntax.parameter(definition, slot), 1);
            const type = resolveType(syntax, node, types);
            if (types.kind(type) === "Void" && !reports.report(Finding.simple("SIG01", syntax.span(node)))) return null;
            parameters.append(type);
        }
        const annotation = syntax.result(definition);
        const result = resolveType(syntax, annotation, types);
        const callable = types.callable(parameters, result);
        const name = bindings.nameNode(id);
        const previous = families.insert(syntax.nameId(name).index(), types.domain(callable), position);
        if (previous !== null) {
            const first = bindings.nameNode(bindings.declarationAt(previous));
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return null;
        }
        callables.append(callable.index());
        annotations.append(annotation.index());
    }
    return new Headers(types, callables, annotations);
}
