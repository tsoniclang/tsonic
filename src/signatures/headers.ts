import { aliasOrder } from "../binding/aliases.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, type NodeId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { Types } from "../types/formation.js";
import type { ValueRequirements } from "../types/substitution.js";
import { checkCapabilities } from "./capabilities.js";
import { checkStorage } from "./storage.js";
import { type Annotations, SignatureFormation } from "./annotations.js";

export class Headers {
    private readonly table: Types;
    private readonly syntax: Syntax;
    private readonly annotations: Annotations;
    private readonly domains: Uint32Vector;
    readonly requirements: ValueRequirements;

    constructor(types: Types, syntax: Syntax, annotations: Annotations, domains: Uint32Vector,
        requirements: ValueRequirements) {
        this.requirements = requirements;
        this.domains = domains;
        this.table = types;
        this.syntax = syntax;
        this.annotations = annotations;
    }

    count(): uint32 { return this.syntax.definitionCount(); }
    types(): Types { return this.table; }
    resolved(id: DeclarationId): boolean { return this.annotations.get(this.syntax.definition(id.index())) !== null; }

    declaredType(id: DeclarationId): TypeId {
        const type = this.annotations.get(this.syntax.definition(id.index()));
        if (type === null) throw new Error("Invalid declaration type");
        return type;
    }

    callableType(id: DeclarationId): TypeId {
        const kind = this.syntax.kind(this.syntax.definition(id.index()));
        if (kind !== "Method" && kind !== "StaticMethod" && kind !== "Function" && kind !== "Constructor") throw new Error("Not a function");
        return this.declaredType(id);
    }

    receiverAccess(id: DeclarationId): "Read" | "Mut" {
        const definition = this.syntax.definition(id.index());
        if (this.syntax.kind(definition) !== "Method") throw new Error("Not an instance method");
        const receiver = this.syntax.receiver(definition);
        return receiver !== null && this.annotations.access(this.syntax, receiver) === "MutArgument" ? "Mut" : "Read";
    }

    resultType(id: DeclarationId): TypeId { return this.table.resultType(this.callableType(id)); }

    annotation(id: DeclarationId): NodeId { return this.syntax.result(this.syntax.definition(id.index())); }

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
        domains.append(position);
        const kind = syntax.kind(definition);
        if (kind === "Field" || kind === "Constructor" || kind === "Method" || kind === "StaticMethod") {
            formation.header(syntax, bindings, id, types, reports);
            if (reports.stopped()) return null;
            continue;
        }
        if (kind !== "Function") continue;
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
    if (!formation.substitutions.finishRequirements(types, reports)) return null;
    if (!checkStorage(syntax, bindings, types, formation.annotations, reports)) return null;
    if (!checkCapabilities(syntax, bindings, types, formation.annotations, reports)) return null;
    return new Headers(types, syntax, formation.annotations, domains, formation.substitutions.requirements);
}
