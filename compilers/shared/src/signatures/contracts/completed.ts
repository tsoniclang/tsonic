import type { Omitted } from "../../types/relations/substitution.js";
import { subjectOf, subjectScope, subjectType, type ScopeId, type Subject } from "../../types/formation/bounds.js";
import type { OperatorUse, OperatorEvidence } from "./contracts.js";
import { ScalarCalls } from "./scalar-calls.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { sendable, type ThreadCapability } from "../../names/declarations/standard.js";
import { appendRow, type List, popRow, rowCount } from "../../platform/list.js";
import { Id } from "../../base/identity/id.js";
import type { NumericBits } from "../../platform/bits.js";
import type { Reports } from "../../diagnostics/reports.js";
import { IdList } from "../../base/identity/list.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { DeclaredType } from "../../names/declarations/symbol.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { ExternalRules, OperationRule, RulesId } from "../../source/external.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Identifier } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { GroupedType } from "../../syntax/nodes/type-syntax.js";
import { kindNominal } from "../../types/domains/domains.js";
import type { Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import { finishedSignature } from "../../types/relations/origin-projection.js";
import type { ResultMode } from "../../types/rows/origins.js";
import { inputPosition, type SubstitutionMark, type ValuePosition } from "../../types/relations/requirements.js";
import {
    ClassType,
    Input,
    type ParameterList,
    type PassingMode,
    type TypeId,
    type TypeList,
    type TypeRow,
} from "../../types/rows/type-rows.js";

import { AstTypes } from "../types/ast-types.js";
import {
    CallableHeader,
    ClassHeader,
    FieldHeader,
    type Header,
    InterfaceHeader,
    type Declarations,
    type Place,
} from "../types/publication.js";
import { type Contract, Contracts, ClaimSearch, type Offered } from "./contracts.js";
import { Conformance } from "./interfaces.js";
import type { SignatureFormation } from "../types/annotations.js";
import { failureReporter, frameInstaller, installer } from "../inputs/runtime.js";
import { CallableOrigins, resultBinding } from "../inputs/origins.js";
import { inferredSignature, outcome, type ReturnSource } from "../types/results.js";
import { Storage } from "../types/storage.js";
import { actualsOf } from "./applications.js";
import type { Application } from "../inputs/kinds.js";
import { ThreadBounds, ThreadClaim, type ThreadNeeds } from "../types/threads.js";

// One list of distinct results per source. Row zero is the unknown source.
export class NativeLenders {
    private heads: Uint32Vector;
    private links: PairIndex;

    constructor() {
        this.heads = new Uint32Vector(0xffff_ffff);
        this.links = new PairIndex();
    }

    add(this: mut<NativeLenders>, owner: DeclarationId | null, result: TypeId | null): void {
        const key: uint32 = owner === null ? 0 : owner.position + 1;
        const answer: uint32 = result === null ? 0 : result.position + 1;
        this.heads.extend(key + 1);
        if (this.links.insert(key, answer, this.heads.at(key)) === null) {
            this.heads.replace(key, this.links.count());
        }
    }

    first(owner: DeclarationId | null): uint32 {
        const key: uint32 = owner === null ? 0 : owner.position + 1;
        return key < this.heads.count() ? this.heads.at(key) : 0;
    }

    next(link: uint32): uint32 {
        return this.links.valueAt(link - 1);
    }

    result(link: uint32): TypeId | null {
        const answer = this.links.rightAt(link - 1);
        return answer === 0 ? null : new Id<TypeRow>(answer - 1);
    }
}

export class Members {
    nativeLenders: NativeLenders | null;
    deviceBodies: PairIndex;
    scalarCalls: ScalarCalls;
    contracts: Contracts;
    conformance: Conformance;
    storage: Storage;
    asts: AstTypes;

    constructor() {
        this.storage = new Storage();
        this.nativeLenders = null;
        this.deviceBodies = new PairIndex();
        this.scalarCalls = new ScalarCalls();
        this.asts = new AstTypes();
        this.contracts = new Contracts();
        this.conformance = new Conformance();
    }
}

export class Headers {
    private table: mut<Types, types>;
    private formation: mut<SignatureFormation, formation>;
    private declarations: mut<Declarations, rows>;
    private members: mut<Members, members>;
    // Of the type arguments in signatures, in annotations and, as they are checked, in bodies.
    claims: mut<List<ThreadClaim>, claims>;

    constructor(
        types: mut<Types>,
        rows: mut<Declarations>,
        formation: mut<SignatureFormation>,
        members: mut<Members>,
        claims: mut<List<ThreadClaim>>,
    ) {
        this.claims = claims;
        this.formation = formation;
        this.table = types;
        this.declarations = rows;
        this.members = members;
    }

    publishLenders(this: mut<Headers>, lenders: owned<NativeLenders>): void {
        this.members.nativeLenders = move(lenders);
    }

    lenders(): borrow<NativeLenders | null, this> {
        return this.members.nativeLenders;
    }

    substitutionMark(this: mut<Headers>): SubstitutionMark {
        return this.formation.substitutions.mark();
    }
    keepSubstitutions(this: mut<Headers>, mark: SubstitutionMark): void {
        this.formation.substitutions.requirements().keep(mark);
    }
    rewindSubstitutions(this: mut<Headers>, mark: SubstitutionMark): void {
        this.formation.substitutions.rewind(mark);
    }

    module(id: DeclarationId): uint32 | null {
        return this.declarations.module(id);
    }
    bindDevice(this: mut<Headers>, method: DeclarationId, body: DeclarationId): void {
        this.members.deviceBodies.insert(method.position, 0, body.position);
    }

    deviceBody(method: DeclarationId): DeclarationId | null {
        const body = this.members.deviceBodies.lookup(method.position, 0);
        return body === null ? null : new Id<Declaration>(body);
    }

    answer(this: mut<Headers>, id: DeclarationId, term: TypeId): void {
        this.declarations.answer(id, term);
    }

    term(id: DeclarationId): TypeId | null {
        return this.declarations.term(id);
    }

    // The value of the constant with this number, if it is there and a scalar.
    scalar(position: uint32): NumericBits | null {
        const id = this.declarations.numbered(position);
        const term = id === null ? null : this.declarations.term(id);
        const value = term === null ? null : this.table.staticValue(term);
        return value === null || is<string>(value) ? null : value.bits;
    }

    learn(this: mut<Headers>, node: NodeId, term: TypeId): void {
        this.declarations.learn(node, term);
    }
    learned(node: NodeId): TypeId | null {
        return this.declarations.learned(node);
    }
    refuseAnswer(this: mut<Headers>, node: NodeId): void {
        this.declarations.refuseAnswer(node);
    }
    unanswered(node: NodeId): boolean {
        return this.declarations.unanswered(node);
    }

    hasAnnotationWork(): boolean {
        return this.formation.hasWork();
    }
    annotationMark(): uint32 {
        return this.hasAnnotationWork() ? this.formation.mark() : 0;
    }
    rewindAnnotations(this: mut<Headers>, mark: uint32): void {
        this.formation.rewind(mark, this.table);
    }
    callInputs(this: mut<Headers>, bindings: Bindings, site: NodeId, reports: mut<Reports>): boolean {
        return this.formation.callInputs(bindings, this.table, site, reports);
    }

    inputs(root: NodeId): uint32 {
        return this.formation.inputs(root);
    }
    input(root: NodeId, position: uint32): NodeId {
        return this.formation.input(root, position);
    }
    resolve(this: mut<Headers>, bindings: Bindings, root: NodeId, terms: TypeList, reports: mut<Reports>): boolean {
        return this.formation.resolve(bindings, this.table, root, terms, reports);
    }

    valueRequirement(declaration: DeclarationId, position: uint32): ValuePosition | null {
        return this.formation.substitutions.requirement(declaration, position);
    }

    requireInput(this: mut<Headers>, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        return this.formation.substitutions.requirements().value(this.table, type, inputPosition, reports, site);
    }

    implementationDomains(this: mut<Headers>, syntax: Syntax, reports: mut<Reports>): boolean {
        const values = this.formation.substitutions.requirements();
        return this.members.conformance.domains(syntax, this.table, values, reports);
    }

    finishRequirements(this: mut<Headers>, reports: mut<Reports>): boolean {
        return this.formation.substitutions.requirements().finishRequirements(this.table, reports);
    }

    bind(
        this: mut<Headers>,
        declaration: DeclarationId,
        argumentsList: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        return this.formation.substitutions.bind(this.table, declaration, argumentsList, reports, site);
    }

    // Puts the default types behind the arguments that a use writes. False if one of them has a finding.
    complete(this: mut<Headers>, inputs: Omitted, actuals: mut<TypeList>, reports: mut<Reports>, site: Span): boolean {
        return this.formation.substitutions.complete(this.table, inputs, actuals, reports, site);
    }

    actuals(this: mut<Headers>, syntax: Syntax, application: Application, reports: mut<Reports>): TypeList | null {
        return actualsOf(syntax, application, this.table, this.formation, reports);
    }

    // The type constructor that a name stands for. Null for everything else.
    constructorNamed(this: mut<Headers>, bindings: Bindings, written: NodeId, reports: mut<Reports>): TypeId | null {
        const syntax = bindings.syntax();
        let name = written;
        while (is<GroupedType>(syntax.production(name))) {
            name = syntax.child(name, 0);
        }
        const target = is<Identifier>(syntax.production(name)) ? bindings.sourceType(name) : null;
        return is<DeclaredType>(target) ? this.constructorOf(bindings, target.owner, written, reports) : null;
    }

    constructorOf(
        this: mut<Headers>,
        bindings: Bindings,
        owner: DeclarationId,
        written: NodeId,
        reports: mut<Reports>,
    ): TypeId | null {
        if (is<InterfaceHeader>(this.at(owner))) {
            return null;
        }
        return this.formation.constructorType(bindings, owner, this.table, written, reports);
    }

    answers(
        this: mut<Headers>,
        declaration: DeclarationId,
        argumentsList: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        return this.formation.substitutions.answers(this.table, declaration, argumentsList, reports, site);
    }

    receiver(this: mut<Headers>, type: TypeId, reports: mut<Reports>, site: Span): Environment | null {
        return this.formation.substitutions.receiver(this.table, type, reports, site);
    }

    // Apply the constructor with the same substitutions as an ordinary written application.
    openConstructor(
        this: mut<Headers>,
        constructor: TypeId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        return this.formation.substitutions.apply(this.table, constructor, actuals, reports, site);
    }

    project(
        this: mut<Headers>,
        environment: Environment,
        type: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        return this.formation.substitutions.project(this.table, environment, type, reports, site);
    }

    scalarCalls(): borrow<ScalarCalls> {
        return this.members.scalarCalls;
    }
    editScalarCalls(this: mut<Headers>): mut<ScalarCalls> {
        return this.members.scalarCalls;
    }
    scopeAt(bindings: Bindings, site: NodeId): ScopeId | null {
        return this.formation.scopeAt(bindings, site);
    }

    subjectAt(bindings: Bindings, site: NodeId, subject: Subject): Subject {
        if (subjectScope(subject) !== null) {
            return subject;
        }
        const scope = this.scopeAt(bindings, site);
        return subjectOf(scope, subjectType(subject));
    }

    types(): borrow<Types> {
        return this.table;
    }
    editTypes(this: mut<Headers>): mut<Types> {
        return this.table;
    }
    at(id: DeclarationId): Header | null {
        return this.declarations.at(id);
    }
    // A body can name a class whose storage would contain itself.
    contained(this: mut<Headers>, bindings: Bindings, reports: mut<Reports>): boolean {
        const before = reports.findingCount();
        return (
            !this.members.storage.complete ||
            (this.members.storage.close(bindings, this.table, this.formation.annotations, reports) &&
                reports.findingCount() === before)
        );
    }

    typeAt(node: NodeId): TypeId | null {
        return this.formation.annotations.get(node);
    }

    // Whether the type is one of an AST, or has one in it.
    leadsToAst(this: mut<Headers>, bindings: Bindings, type: TypeId): boolean {
        return this.members.asts.leads(bindings, this.table, this.formation.annotations, type);
    }

    loanAccess(node: NodeId): ResultMode {
        return this.formation.annotations.loans.access(node);
    }
    parameterAccess(syntax: Syntax, parameter: NodeId): PassingMode {
        return this.formation.annotations.access(syntax, parameter);
    }

    // A constructor returns its owner. An ordinary result may also name a field that has just become concrete.
    resultContract(
        this: mut<Headers>,
        header: CallableHeader,
        constructed: TypeId | null,
        site: Span,
        reports: mut<Reports>,
    ): CallableHeader | null {
        const type = header.signature;
        const result = constructed ?? this.table.resultType(type);
        const signature = finishedSignature(this.table, type, result, site, reports);
        if (signature === null) {
            return null;
        }
        if (signature.same(type)) {
            return header;
        }
        return new CallableHeader(signature, header.receiver, header.bodyResult, header.external, header.suspension);
    }

    // An arrow with a written result. Its body is checked after the headers, so its signature forms here.
    arrow(
        this: mut<Headers>,
        bindings: Bindings,
        node: NodeId,
        parameters: ParameterList,
        result: TypeId,
        reports: mut<Reports>,
    ): TypeId | null {
        const origins = new CallableOrigins(node, null, null, parameters, result);
        const binding = resultBinding(bindings, this.table, this.formation.annotations.loans, origins, reports);
        return binding === null ? null : this.table.callable(parameters, result, binding);
    }

    // An arrow whose body gives this result. A result that is a loan or holds one is refused, because it has to be written.
    inferredArrow(
        this: mut<Headers>,
        bindings: Bindings,
        node: NodeId,
        parameters: ParameterList,
        result: TypeId,
        reports: mut<Reports>,
    ): TypeId | null {
        const origins = new CallableOrigins(
            node,
            null,
            null,
            parameters,
            outcome(bindings.syntax(), node, result, this.table),
        );
        return inferredSignature(bindings, origins, this.table, reports);
    }

    // What the methods of the type do is not asked here.
    sendable(syntax: Syntax, subject: Subject, reports: mut<Reports>, site: Span): boolean {
        const bounds = new ThreadBounds(syntax, this.table, this.formation.annotations);
        return bounds.supports(new ThreadClaim(site, subject, sendable), reports);
    }

    requireThread(this: mut<Headers>, syntax: Syntax, claim: ThreadClaim, reports: mut<Reports>): boolean {
        const bounds = new ThreadBounds(syntax, this.table, this.formation.annotations);
        if (!bounds.supports(claim, reports)) {
            return false;
        }
        appendRow(this.claims, claim);
        return true;
    }

    threadNeeds(
        syntax: Syntax,
        subject: Subject,
        capability: ThreadCapability,
        reports: mut<Reports>,
        site: Span,
    ): ThreadNeeds {
        const bounds = new ThreadBounds(syntax, this.table, this.formation.annotations);
        return bounds.needs(new ThreadClaim(site, subject, capability), reports);
    }

    readOperator(write: DeclarationId): DeclarationId | null {
        return this.formation.readOperator(write);
    }

    claimMark(): uint32 {
        return rowCount(this.claims);
    }
    rewindClaims(this: mut<Headers>, mark: uint32): void {
        while (rowCount(this.claims) > mark) {
            popRow(this.claims);
        }
    }

    // The definitions of the methods behind a claim on an open type.
    claimed(syntax: Syntax, claim: ThreadClaim, reports: mut<Reports>): IdList<Declaration> {
        const bounds = new ThreadBounds(syntax, this.table, this.formation.annotations);
        return bounds.methods(claim, reports);
    }

    dropHook(id: DeclarationId): DeclarationId | null {
        return this.declarations.dropHook(id);
    }
    requiresFinish(id: DeclarationId): boolean {
        return this.declarations.requiresFinish(id);
    }

    // The type whose claims an application of a class has.
    claimant(type: TypeId): TypeId {
        const header = this.table.kind(type).same(kindNominal) ? this.at(this.table.nominalOwner(type)) : null;
        return is<ClassHeader>(header) ? header.type : type;
    }

    claimCount(type: TypeId): uint32 {
        const group = this.members.contracts.groupIndex(type);
        return group === null ? 0 : this.members.contracts.group(group).count();
    }

    claim(type: TypeId, slot: uint32): Contract {
        const group = this.members.contracts.groupIndex(type);
        if (group === null) {
            throw new Error("Missing claim group");
        }
        return this.members.contracts.inGroup(this.members.contracts.group(group), slot);
    }

    bound(head: NodeId): Contract {
        return this.members.contracts.atHead(head);
    }

    operatorCandidates(
        this: mut<Headers>,
        bindings: Bindings,
        use: OperatorUse,
        reports: mut<Reports>,
    ): List<OperatorEvidence> {
        return use.candidates(bindings, this.table, this.formation, reports);
    }

    witness(
        this: mut<Headers>,
        actual: TypeId,
        owner: DeclarationId,
        inputs: TypeList,
        site: Span,
        reports: mut<Reports>,
    ): NodeId | null {
        const receiver = this.claimant(actual);
        let search = new ClaimSearch(this.table, this.formation.substitutions, this.members.contracts, reports, site);
        return search.matching(receiver, actual, owner, inputs, false);
    }

    // The claim of a class for exactly this applied interface.
    shows(this: mut<Headers>, type: TypeId, seen: TypeId, site: Span, reports: mut<Reports>): NodeId | null {
        const receiver = this.claimant(type);
        const owner = this.table.nominalOwner(seen);
        let inputs = new IdList<TypeRow>();
        for (let slot: uint32 = 0; slot < this.table.argumentCount(seen); slot += 1) {
            inputs.append(this.table.argument(seen, slot));
        }
        let search = new ClaimSearch(this.table, this.formation.substitutions, this.members.contracts, reports, site);
        return search.matching(receiver, type, owner, inputs, false);
    }

    // The interface with the arguments that a type which is no interface has for it.
    offered(this: mut<Headers>, type: TypeId, owner: DeclarationId, site: Span, reports: mut<Reports>): Offered {
        const receiver = this.claimant(type);
        let search = new ClaimSearch(this.table, this.formation.substitutions, this.members.contracts, reports, site);
        return search.offered(receiver, type, owner);
    }

    implementation(head: NodeId, required: DeclarationId): DeclarationId | null {
        return this.members.conformance.evidence.implementation(head, required);
    }

    receiverAccess(id: DeclarationId): PassingMode | null {
        const header = this.at(id);
        if (is<CallableHeader>(header)) {
            return header.receiver;
        }
        return this.openResult(id) ? this.declarations.opening(id).receiver : null;
    }

    // Whether the function has no result yet, because its body was not checked. It has no type, but its inputs are known.
    openResult(id: DeclarationId): boolean {
        return this.declarations.unfinished(id);
    }

    // The `return` expressions that gave the result, each with its own type. None if the result is written.
    returnCount(id: DeclarationId): uint32 {
        return this.declarations.returnCount(id);
    }
    returnAt(id: DeclarationId, position: uint32): ReturnSource {
        return this.declarations.returnAt(id, position);
    }

    parameter(id: DeclarationId, position: uint32): Input {
        const header = this.at(id);
        if (is<CallableHeader>(header)) {
            return this.table.input(header.signature, position);
        }
        const open = this.declarations.opening(id);
        return new Input(open.inputs.types().at(position), open.inputs.access(position));
    }

    bodyResult(id: DeclarationId): TypeId | null {
        const header = this.at(id);
        return is<CallableHeader>(header) ? header.bodyResult : null;
    }

    private driverSignature(bindings: Bindings, id: DeclarationId): TypeId | null {
        const header = this.at(id);
        if (
            !is<CallableHeader>(header) ||
            header.receiver !== null ||
            header.external !== null ||
            header.suspension !== null ||
            bindings.typeCount(id) !== 0 ||
            bindings.quotedCount(id) !== 0 ||
            !this.hasBody(bindings, id) ||
            this.table.open(header.signature)
        ) {
            return null;
        }
        return header.signature;
    }

    canInstall(bindings: Bindings, id: DeclarationId): boolean {
        const signature = this.driverSignature(bindings, id);
        return signature !== null && installer(this.table, signature);
    }

    canReport(bindings: Bindings, id: DeclarationId): boolean {
        const signature = this.driverSignature(bindings, id);
        return signature !== null && failureReporter(this.table, signature);
    }

    canFrame(bindings: Bindings, id: DeclarationId): boolean {
        const signature = this.driverSignature(bindings, id);
        return signature !== null && frameInstaller(this.table, signature);
    }

    // Whether it has a body that the program can run. A function of an interface and an external operation have none. The body in
    // a file for all targets that is not in force does not count.
    hasBody(bindings: Bindings, id: DeclarationId): boolean {
        const header = this.at(id);
        if (
            !is<CallableHeader>(header) ||
            header.external !== null ||
            bindings.syntax().outlined(bindings.definition(id))
        ) {
            return false;
        }
        const owner = bindings.parent(id);
        return owner === null || !is<InterfaceHeader>(this.at(owner));
    }

    // Whether an instance of it can run: it has a body, or it calls something without one.
    runs(bindings: Bindings, id: DeclarationId): boolean {
        const header = this.at(id);
        return (is<CallableHeader>(header) && header.external !== null) || this.hasBody(bindings, id);
    }

    // The contract of a function without a body.
    contract(this: mut<Headers>, rules: owned<ExternalRules>): RulesId {
        return this.declarations.contract(move(rules));
    }
    rules(id: owned<RulesId>): borrow<ExternalRules> {
        return this.declarations.rules(id);
    }
    completeRules(this: mut<Headers>, id: RulesId, effects: OperationRule): void {
        this.declarations.completeRules(id, effects);
    }

    split(this: mut<Headers>, id: RulesId, places: owned<List<Place>>): void {
        this.declarations.split(id, move(places));
    }
    placeCount(id: RulesId): uint32 {
        return this.declarations.placeCount(id);
    }
    place(id: RulesId, index: uint32): Place {
        return this.declarations.place(id, index);
    }

    // The contract of an application, if it was asked for before.
    applied(rules: RulesId, owner: uint32, actuals: uint32): RulesId | null {
        return this.declarations.application(rules, owner, actuals);
    }
    apply(this: mut<Headers>, rules: RulesId, owner: uint32, actuals: uint32, closed: owned<ExternalRules>): RulesId {
        return this.declarations.apply(rules, owner, actuals, move(closed));
    }

    // Applications formed in bodies arrive after the initial storage walk.
    resolveComponent(
        this: mut<Headers>,
        bindings: Bindings,
        type: TypeId,
        field: DeclarationId,
        site: Span,
        reports: mut<Reports>,
    ): TypeId | null {
        const known = this.component(type, field);
        if (known !== null) {
            return known;
        }
        if (!this.table.open(type)) {
            const start = this.table.layouts.components.count();
            if (
                !this.formation.components(bindings, this.table, type, reports) ||
                !this.formation.finishComponents(bindings, this.table, start, reports)
            ) {
                return null;
            }
            return this.component(type, field);
        }
        const header = this.at(field);
        if (!is<FieldHeader>(header)) {
            throw new Error("Expected field of a class");
        }
        const projected = this.formation.substitutions.member(this.table, type, header.type, reports, site);
        if (projected !== null) {
            this.table.layouts.components.insert(type.position, field.position, projected.position);
        }
        return projected;
    }

    // What is written in a class, for this closed type of it.
    received(this: mut<Headers>, type: TypeId, written: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        return this.formation.substitutions.member(this.table, type, written, reports, site);
    }

    component(type: TypeId, field: DeclarationId): TypeId | null {
        const entry = this.at(field);
        const receiver = this.table.at(type).shape;
        if (!is<FieldHeader>(entry) || !is<ClassType>(receiver) || !receiver.declaration.same(entry.owner)) {
            throw new Error("Field does not belong to receiver");
        }
        if (receiver.actuals.count === 0) {
            return entry.type;
        }
        const index = this.table.layouts.components.lookup(type.position, field.position);
        return index === null ? null : new Id<TypeRow>(index);
    }
}
