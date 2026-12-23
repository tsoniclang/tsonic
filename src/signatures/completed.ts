import type { Bindings } from "../names/scopes.js";
import { sendable } from "../names/standard.js";
import { type List, popRow, rowCount } from "../platform/list.js";
import { Id } from "../base/id.js";
import type { Reports } from "../diagnostics/reports.js";
import type { IdList } from "../base/id-list.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import { Error, is, type borrow, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { ExternalSlot } from "../syntax/external-slot.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import type { Environment } from "../types/environments.js";
import type { Types } from "../types/formation.js";
import type { ResultMode } from "../types/origins.js";
import { inputPosition, type SubstitutionMark, type ValuePosition } from "../types/requirements.js";
import { ClassType, type ParameterList, type PassingMode, type TypeId, type TypeList, type TypeRow, type Variable } from "../types/type-rows.js";

import { CallableHeader, FieldHeader, type Header, type Declarations, type MemberEvidence } from "./publication.js";
import type { SignatureFormation } from "./annotations.js";
import { CallableOrigins, resultBinding } from "./origins.js";
import { permitsThreads, type ThreadInput } from "./applications.js";
import { ThreadBounds, ThreadClaim } from "./threads.js";

export class Headers {
    private table: mut<Types, types>;
    private formation: mut<SignatureFormation, formation>;
    private declarations: mut<Declarations, rows>;
    private readonly evidence: borrow<MemberEvidence, evidence>;
    // Of the type arguments in signatures, in annotations and, as they are checked, in bodies.
    claims: mut<List<ThreadClaim>, claims>;

    constructor(types: mut<Types>, rows: mut<Declarations>, formation: mut<SignatureFormation>, evidence: MemberEvidence,
        claims: mut<List<ThreadClaim>>) {
        this.claims = claims;
        this.formation = formation;
        this.table = types;
        this.declarations = rows;
        this.evidence = evidence;
    }

    substitutionMark(this: mut<Headers>): SubstitutionMark { return this.formation.substitutions.mark(); }
    rewindSubstitutions(this: mut<Headers>, mark: SubstitutionMark): void {
        this.formation.substitutions.rewind(mark);
    }

    module(id: DeclarationId): uint32 | null { return this.declarations.module(id); }
    answer(this: mut<Headers>, id: DeclarationId, term: TypeId): void { this.declarations.answer(id, term); }

    term(id: DeclarationId): TypeId | null { return this.declarations.term(id); }

    annotationMark(): uint32 { return this.formation.mark(); }
    rewindAnnotations(this: mut<Headers>, mark: uint32): void { this.formation.rewind(mark); }
    inputs(root: NodeId): uint32 { return this.formation.inputs(root); }
    input(root: NodeId, position: uint32): NodeId { return this.formation.input(root, position); }
    resolve(this: mut<Headers>, bindings: Bindings, root: NodeId, terms: TypeList, reports: mut<Reports>): boolean {
        return this.formation.resolve(bindings, this.table, root, terms, reports);
    }

    valueRequirement(declaration: DeclarationId, position: uint32): ValuePosition | null {
        return this.formation.substitutions.requirement(declaration, position);
    }

    requirePattern(this: mut<Headers>, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        return this.formation.substitutions.requirements().value(this.table, type, inputPosition, reports, site);
    }

    finishRequirements(this: mut<Headers>, reports: mut<Reports>): boolean {
        return this.formation.substitutions.requirements().finishRequirements(this.table, reports);
    }

    bind(this: mut<Headers>, declaration: DeclarationId, argumentsList: TypeList, reports: mut<Reports>,
        site: Span): Environment | null {
        return this.formation.substitutions.bind(this.table, declaration, argumentsList, reports, site);
    }

    receiver(this: mut<Headers>, type: TypeId, reports: mut<Reports>, site: Span): Environment | null {
        return this.formation.substitutions.receiver(this.table, type, reports, site);
    }

    project(this: mut<Headers>, environment: Environment, type: TypeId, reports: mut<Reports>, site: Span): TypeId | null {
        return this.formation.substitutions.project(this.table, environment, type, reports, site);
    }

    types(): borrow<Types> { return this.table; }
    editTypes(this: mut<Headers>): mut<Types> { return this.table; }
    at(id: DeclarationId): Header | null { return this.declarations.at(id); }
    typeAt(node: NodeId): TypeId | null { return this.formation.annotations.get(node); }
    loanAccess(node: NodeId): ResultMode { return this.formation.annotations.loans.access(node); }
    parameterAccess(syntax: Syntax, parameter: NodeId): PassingMode { return this.formation.annotations.access(syntax, parameter); }

    // An arrow with a written result. Its body is checked after the headers, so its signature forms here.
    arrow(this: mut<Headers>, bindings: Bindings, node: NodeId, parameters: ParameterList, result: TypeId,
        reports: mut<Reports>): TypeId | null {
        const origins = new CallableOrigins(node, null, null, parameters, result);
        const binding = resultBinding(bindings, this.table, this.formation.annotations.loans, origins, reports);
        return binding === null ? null : this.table.callable(parameters, result, binding);
    }

    // What the methods of the type do is not asked here.
    sendable(syntax: Syntax, type: TypeId, reports: mut<Reports>, site: Span): boolean {
        const bounds = new ThreadBounds(syntax, this.table, this.formation.annotations);
        return bounds.supports(new ThreadClaim(site, type, sendable), reports);
    }

    permitsThreads(this: mut<Headers>, syntax: Syntax, parameter: Variable, input: ThreadInput, reports: mut<Reports>): boolean {
        const bounds = new ThreadBounds(syntax, this.table, this.formation.annotations);
        return permitsThreads(bounds, parameter, input, this.claims, reports);
    }

    claimMark(): uint32 { return rowCount(this.claims); }
    rewindClaims(this: mut<Headers>, mark: uint32): void {
        while (rowCount(this.claims) > mark) popRow(this.claims);
    }

    // The definitions of the methods behind a claim on an open type.
    claimed(syntax: Syntax, claim: ThreadClaim, reports: mut<Reports>): IdList<Declaration> {
        const bounds = new ThreadBounds(syntax, this.table, this.formation.annotations);
        return bounds.methods(claim, reports);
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
        const projected = this.formation.substitutions.member(this.table, type, header.type, reports, site);
        if (projected !== null) this.table.layouts.components.insert(type.position, field.position, projected.position);
        return projected;
    }

    component(type: TypeId, field: DeclarationId): TypeId | null {
        const entry = this.at(field);
        const receiver = this.table.at(type).shape;
        if (!is<FieldHeader>(entry) || !is<ClassType>(receiver) || !receiver.declaration.same(entry.owner)) {
            throw new Error("Field does not belong to receiver");
        }
        if (receiver.actuals.count === 0) return entry.type;
        const index = this.table.layouts.components.lookup(type.position, field.position);
        return index === null ? null : new Id<TypeRow>(index);
    }
}
