import { aliasOrder } from "../binding/aliases.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { Types } from "../types/formation.js";
import { type Annotations, SignatureFormation } from "./annotations.js";

export class Headers {
    private readonly table: Types;
    private readonly definitions: Uint32Vector;
    private readonly results: Uint32Vector;
    private readonly annotations: Annotations;
    private readonly domains: Uint32Vector;

    constructor(types: Types, definitions: Uint32Vector, results: Uint32Vector, annotations: Annotations,
        domains: Uint32Vector) {
        this.domains = domains;
        this.table = types;
        this.definitions = definitions;
        this.results = results;
        this.annotations = annotations;
    }

    count(): uint32 { return this.definitions.count(); }
    types(): Types { return this.table; }
    resolved(id: DeclarationId): boolean { return this.annotations.get(new NodeId(this.definitions.at(id.index()))) !== null; }

    declaredType(id: DeclarationId): TypeId {
        const type = this.annotations.get(new NodeId(this.definitions.at(id.index())));
        if (type === null) throw new Error("Invalid declaration type");
        return type;
    }

    callableType(id: DeclarationId): TypeId {
        if (this.results.at(id.index()) === 0) throw new Error("Not a function");
        return this.declaredType(id);
    }

    resultType(id: DeclarationId): TypeId { return this.table.resultType(this.callableType(id)); }

    annotation(id: DeclarationId): NodeId {
        const result = this.results.at(id.index());
        if (result === 0) throw new Error("Not a function");
        return new NodeId(result);
    }

    sameDomain(left: DeclarationId, right: DeclarationId): boolean {
        return this.domains.at(left.index()) === this.domains.at(right.index());
    }

    typeAt(node: NodeId): TypeId | null { return this.annotations.get(node); }
}

export function resolveHeaders(syntax: Syntax, bindings: Bindings, reports: mut<Reports>): Headers | null {
    if (reports.stopped()) return null;
    if (!syntax.admitPass("headers", reports)) return null;
    const order = aliasOrder(syntax, bindings, reports);
    if (order === null) return null;
    const types = new Types();
    const definitions = new Uint32Vector(bindings.count());
    const results = new Uint32Vector(bindings.count());
    const formation = new SignatureFormation(syntax.count());
    const families = new PairIndex();
    const signatures = new PairIndex();
    const domains = new Uint32Vector(bindings.count());
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        if (syntax.kind(definition) === "Class") formation.declareClass(syntax, definition, id, types);
    }
    for (let position: uint32 = 0; position < order.count(); position += 1) {
        const id = bindings.declarationAt(order.at(position));
        formation.header(syntax, bindings, id, types, reports);
        if (reports.stopped()) return null;
    }
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        definitions.append(definition.index());
        domains.append(position);
        if (syntax.kind(definition) !== "Function") {
            results.append(0);
            continue;
        }
        results.append(syntax.result(definition).index());
        const callable = formation.header(syntax, bindings, id, types, reports);
        if (reports.stopped()) return null;
        if (callable === null) continue;
        const name = bindings.nameNode(id);
        const arity = syntax.typeParameterCount(definition);
        const group = families.insert(syntax.nameId(name).index(), arity, position) ?? position;
        const domain = formation.substitutions.renamedDomain(types, id, callable, bindings.declarationAt(group),
            arity, reports, syntax.span(name));
        if (domain === null) return null;
        const previous = signatures.insert(group, domain, position);
        if (previous !== null) {
            domains.replace(position, previous);
            const first = bindings.nameNode(bindings.declarationAt(previous));
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return null;
        }
    }
    return new Headers(types, definitions, results, formation.annotations, domains);
}
