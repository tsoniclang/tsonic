import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { TypeList, type Types } from "../types/formation.js";

export class Annotations {
    private rows: Uint32Vector;

    constructor(nodes: uint32) {
        this.rows = new Uint32Vector(nodes);
        this.rows.reserve(nodes);
        for (let index: uint32 = 0; index < nodes; index += 1) this.rows.append(0);
    }

    assign(this: mut<Annotations>, node: NodeId, type: TypeId): void {
        if (this.rows.at(node.index()) !== 0) throw new Error("Duplicate annotation decision");
        this.rows.replace(node.index(), type.index() + 1);
    }

    get(node: NodeId): TypeId | null {
        const row = this.rows.at(node.index());
        return row === 0 ? null : new TypeId(row - 1);
    }
}

function callable(syntax: Syntax, node: NodeId, types: mut<Types>, annotations: Annotations,
    items: mut<TypeList>): TypeId | null {
    const result = annotations.get(syntax.result(node));
    if (result === null) return null;
    items.clear();
    for (let slot: uint32 = 0; slot < syntax.parameterCount(node); slot += 1) {
        const type = annotations.get(syntax.parameter(node, slot));
        if (type === null) return null;
        items.append(type);
    }
    return types.callable(items, result);
}

function union(syntax: Syntax, node: NodeId, types: mut<Types>, annotations: Annotations,
    items: mut<TypeList>, reports: mut<Reports>): TypeId | null {
    items.clear();
    for (let arm: uint32 = 0; arm < syntax.childCount(node); arm += 1) {
        const member = syntax.child(node, arm);
        const type = annotations.get(member);
        if (type === null) continue;
        if (types.kind(type) === "Void") {
            if (!reports.report(Finding.simple("SIG02", syntax.span(member)))) return null;
        } else items.append(type);
    }
    if (items.count() !== syntax.childCount(node)) return null;
    return types.union(items, reports, syntax.span(node));
}

function resolve(syntax: Syntax, node: NodeId, types: mut<Types>, annotations: mut<Annotations>,
    items: mut<TypeList>, reports: mut<Reports>): TypeId | null {
    switch (syntax.kind(node)) {
        case "VoidType": return types.primitive("Void");
        case "BooleanType": return types.primitive("Boolean");
        case "StringType": return types.primitive("String");
        case "NeverType": return types.primitive("Never");
        case "NullType":
        case "UndefinedType": return types.primitive("Absence");
        case "GroupedType": return annotations.get(syntax.child(node, 0));
        case "Parameter":
        case "SignatureInput": {
            const annotation = syntax.child(node, 1);
            const type = annotations.get(annotation);
            if (type === null) return null;
            if (types.kind(type) === "Void") {
                reports.report(Finding.simple("SIG01", syntax.span(annotation)));
                return null;
            }
            annotations.assign(syntax.child(node, 0), type);
            return type;
        }
        case "FunctionType": return callable(syntax, node, types, annotations, items);
        case "UnionType": return union(syntax, node, types, annotations, items, reports);
        default: throw new Error("Unexpected type syntax");
    }
}

export function resolveHeader(syntax: Syntax, bindings: Bindings, id: DeclarationId, types: mut<Types>,
    annotations: mut<Annotations>, items: mut<TypeList>, reports: mut<Reports>): TypeId | null {
    const definition = bindings.definition(id);
    const name = bindings.nameNode(id);
    const alias = syntax.kind(definition) === "TypeAlias";
    const end = alias ? bindings.extent(id, syntax) : syntax.body(definition).index();
    for (let after = end; after > name.index() + 1; after -= 1) {
        const node = new NodeId(after - 1);
        const kind = syntax.kind(node);
        if (kind === "BindingName") continue;
        if (kind === "TypeName") {
            const target = bindings.typeDeclaration(node);
            if (target !== null) {
                const type = annotations.get(bindings.definition(target));
                if (type !== null) annotations.assign(node, type);
            }
            continue;
        }
        const type = resolve(syntax, node, types, annotations, items, reports);
        if (reports.stopped()) return null;
        if (type !== null) annotations.assign(node, type);
    }
    const result = alias ? annotations.get(syntax.child(definition, 1))
        : callable(syntax, definition, types, annotations, items);
    if (result !== null) annotations.assign(definition, result);
    return result;
}
