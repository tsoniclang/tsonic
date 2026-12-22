import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Table } from "../base/table.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { ExternalSlot } from "../syntax/external-slot.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import type { Environment } from "../types/environments.js";
import type { Types } from "../types/formation.js";
import type { ResultMode } from "../types/origins.js";
import { inputPosition, type ValuePosition } from "../types/requirements.js";
import type { Substitutions } from "../types/substitution.js";
import { ClassType, type ParameterList, type PassingMode, type TypeId, type TypeList, type TypeRow } from "../types/type-rows.js";
import { CallableOrigins, resultBinding } from "./origins.js";
import type { Annotations } from "./type-syntax.js";

export class CallableHeader implements ImplicitlyCopyable {
    readonly signature: TypeId;
    readonly receiver: PassingMode | null;
    readonly bodyResult: TypeId;
    readonly external: ExternalSlot | null;

    constructor(signature: TypeId, receiver: PassingMode | null, bodyResult: TypeId, external: ExternalSlot | null) {
        this.signature = signature;
        this.receiver = receiver;
        this.bodyResult = bodyResult;
        this.external = external;
    }
}

export class ClassHeader implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly fields: uint32;
    readonly reference: boolean;

    constructor(type: TypeId, fields: uint32, reference: boolean) {
        this.type = type;
        this.fields = fields;
        this.reference = reference;
    }
}

export class InterfaceHeader implements ImplicitlyCopyable {
    readonly self: TypeId;
    readonly value: TypeId | null;

    constructor(self: TypeId, value: TypeId | null) {
        this.self = self;
        this.value = value;
    }
}

export class FieldHeader implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly type: TypeId;
    readonly access: ResultMode;

    constructor(owner: DeclarationId, type: TypeId, access: ResultMode) {
        this.owner = owner;
        this.type = type;
        this.access = access;
    }
}

export class AliasHeader implements ImplicitlyCopyable {
    readonly target: TypeId;

    constructor(target: TypeId) { this.target = target; }
}

export class ConstantHeader implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

export type Header = CallableHeader | ClassHeader | InterfaceHeader | FieldHeader | AliasHeader | ConstantHeader;

export class Declarations {
    private headers: Table<Declaration, Header | null>;
    hooks: PairIndex;
    components: PairIndex;

    constructor(count: uint32) {
        this.headers = new Table<Declaration, Header | null>();
        this.hooks = new PairIndex();
        this.components = new PairIndex();
        for (let index: uint32 = 0; index < count; index += 1) this.headers.append(null);
    }

    count(): uint32 { return this.headers.count(); }
    at(id: DeclarationId): Header | null { return this.headers.at(id); }

    publish(this: mut<Declarations>, id: DeclarationId, header: Header): void {
        if (this.at(id) !== null) throw new Error("Header already published");
        this.headers.exchange(id, header);
    }

    dropHook(id: DeclarationId): DeclarationId | null {
        const hook = this.hooks.lookup(id.position, 0);
        return hook === null ? null : new Id<Declaration>(hook);
    }

    requiresFinish(id: DeclarationId): boolean { return this.hooks.lookup(id.position, 1) !== null; }
}

// The conformance pass writes evidence once. The pending domain checks
// stay with that pass and do not escape into the result.
export class MemberEvidence {
    private implementations: PairIndex;
    private requirements: PairIndex;

    constructor() {
        this.implementations = new PairIndex();
        this.requirements = new PairIndex();
    }

    implementation(head: NodeId, required: DeclarationId): DeclarationId | null {
        const id = this.implementations.lookup(head.position, required.position);
        return id === null ? null : new Id<Declaration>(id);
    }

    requirement(head: NodeId, required: DeclarationId): TypeId | null {
        const id = this.requirements.lookup(head.position, required.position);
        return id === null ? null : new Id<TypeRow>(id);
    }

    recordRequirement(this: mut<MemberEvidence>, head: NodeId, required: DeclarationId, signature: TypeId): void {
        this.requirements.insert(head.position, required.position, signature.position);
    }

    implement(this: mut<MemberEvidence>, head: NodeId, required: DeclarationId, candidate: DeclarationId): void {
        this.implementations.insert(head.position, required.position, candidate.position);
    }
}

export class Headers {
    private table: mut<Types, types>;
    private substitutions: mut<Substitutions, substitutions>;
    private declarations: mut<Declarations, rows>;
    private readonly annotations: borrow<Annotations, annotations>;
    private readonly evidence: borrow<MemberEvidence, evidence>;

    constructor(types: mut<Types>, rows: mut<Declarations>, annotations: Annotations, evidence: MemberEvidence,
        substitutions: mut<Substitutions>) {
        this.substitutions = substitutions;
        this.table = types;
        this.declarations = rows;
        this.annotations = annotations;
        this.evidence = evidence;
    }

    valueRequirement(declaration: DeclarationId, position: uint32): ValuePosition | null {
        return this.substitutions.requirement(declaration, position);
    }

    requirePattern(this: mut<Headers>, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        return this.substitutions.requirements().value(this.table, type, inputPosition, reports, site);
    }

    finishRequirements(this: mut<Headers>, reports: mut<Reports>): boolean {
        return this.substitutions.requirements().finishRequirements(this.table, reports);
    }

    bind(this: mut<Headers>, declaration: DeclarationId, argumentsList: TypeList, reports: mut<Reports>,
        site: Span): Environment | null {
        return this.substitutions.bind(this.table, declaration, argumentsList, reports, site);
    }

    receiver(this: mut<Headers>, type: TypeId, reports: mut<Reports>, site: Span): Environment | null {
        return this.substitutions.receiver(this.table, type, reports, site);
    }

    project(this: mut<Headers>, environment: Environment, type: TypeId, reports: mut<Reports>, site: Span): TypeId | null {
        return this.substitutions.project(this.table, environment, type, reports, site);
    }

    types(): borrow<Types> { return this.table; }
    editTypes(this: mut<Headers>): mut<Types> { return this.table; }
    at(id: DeclarationId): Header | null { return this.declarations.at(id); }
    typeAt(node: NodeId): TypeId | null { return this.annotations.get(node); }
    loanAccess(node: NodeId): ResultMode { return this.annotations.loans.access(node); }
    parameterAccess(syntax: Syntax, parameter: NodeId): PassingMode { return this.annotations.access(syntax, parameter); }

    // An arrow with a written result. Its body is checked after the headers, so its signature forms here.
    arrow(this: mut<Headers>, bindings: Bindings, node: NodeId, parameters: ParameterList, result: TypeId,
        reports: mut<Reports>): TypeId | null {
        const origins = new CallableOrigins(node, null, null, parameters, result);
        const binding = resultBinding(bindings, this.table, this.annotations.loans, origins, reports);
        return binding === null ? null : this.table.callable(parameters, result, binding);
    }

    dropHook(id: DeclarationId): DeclarationId | null { return this.declarations.dropHook(id); }
    requiresFinish(id: DeclarationId): boolean { return this.declarations.requiresFinish(id); }

    implementation(head: NodeId, required: DeclarationId): DeclarationId | null {
        return this.evidence.implementation(head, required);
    }

    requirement(head: NodeId, required: DeclarationId): TypeId | null {
        return this.evidence.requirement(head, required);
    }

    receiverAccess(id: DeclarationId): PassingMode | null {
        const header = this.at(id);
        return is<CallableHeader>(header) ? header.receiver : null;
    }

    bodyResult(id: DeclarationId): TypeId | null {
        const header = this.at(id);
        return is<CallableHeader>(header) ? header.bodyResult : null;
    }

    external(id: DeclarationId): ExternalSlot | null {
        const header = this.at(id);
        return is<CallableHeader>(header) ? header.external : null;
    }

    domain(id: DeclarationId): uint32 | null {
        const header = this.at(id);
        return is<CallableHeader>(header) ? this.table.domain(header.signature) : null;
    }

    // Applications formed in bodies arrive after the initial storage walk.
    resolveComponent(this: mut<Headers>, type: TypeId, field: DeclarationId, site: Span,
        reports: mut<Reports>): TypeId | null {
        const known = this.component(type, field);
        if (known !== null) return known;
        const header = this.at(field);
        if (!is<FieldHeader>(header)) throw new Error("Expected field of a class");
        const projected = this.substitutions.member(this.table, type, header.type, reports, site);
        if (projected !== null) this.declarations.components.insert(type.position, field.position, projected.position);
        return projected;
    }

    component(type: TypeId, field: DeclarationId): TypeId | null {
        const entry = this.at(field);
        const receiver = this.table.at(type).shape;
        if (!is<FieldHeader>(entry) || !is<ClassType>(receiver) || !receiver.declaration.same(entry.owner)) {
            throw new Error("Field does not belong to receiver");
        }
        if (receiver.actuals.count === 0) return entry.type;
        const index = this.declarations.components.lookup(type.position, field.position);
        return index === null ? null : new Id<TypeRow>(index);
    }
}
