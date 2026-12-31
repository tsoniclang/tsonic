import type { ScopeId } from "../../types/formation/bounds.js";
/** [lld]
 * Return the applications of a delayed annotation only after fitting its arguments.
 * The caller submits them to the same relation as applications formed in headers.
 * Data and work: Queries over completed headers, instance formation and completion of prepared body types
 *   The optional index of native lenders is available only after all external sources are known.
 *   Before publication and on an unresolved source every native owner remains a possible lender.
 * Excludes: Building declaration records
 * Expose raw declared contract groups and operator candidates to the proof owner. Header lookup
 * itself makes no claim about satisfaction. Preserve active scopes when preparing structural thread
 * requests. Each generic declaration has a sealed domain before consumers see it.
 */

import type { Omitted } from "../../types/relations/substitution.js";
import type { Subject } from "../../types/formation/bounds.js";
import type { OperatorUse, OperatorEvidence } from "./contracts.js";
import { design } from "../../design.js";
import { ScalarCalls } from "./scalar-calls.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { sendable, type ThreadCapability } from "../../names/declarations/standard.js";
import { type List } from "../../platform/list.js";
import type { NumericBits } from "../../platform/bits.js";
import type { Reports } from "../../diagnostics/reports.js";
import { IdList } from "../../base/identity/list.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { ExternalRules, OperationRule, RulesId } from "../../source/external.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import type { ResultMode } from "../../types/rows/origins.js";
import { type SubstitutionMark, type ValuePosition } from "../../types/relations/requirements.js";
import { Input, type ParameterList, type PassingMode, type TypeId, type TypeList } from "../../types/rows/type-rows.js";

import { AstTypes } from "../types/ast-types.js";
import { CallableHeader, type Header, type Declarations, type Place } from "../types/publication.js";
import { type Contract, Contracts, type Offered } from "./contracts.js";
import { Conformance } from "./interfaces.js";
import type { SignatureFormation } from "../types/annotations.js";
import { type ReturnSource } from "../types/results.js";
import { Storage } from "../types/storage.js";
import type { Application, ConstructorUse } from "../inputs/kinds.js";
import { ThreadClaim, type ThreadNeeds } from "../types/threads.js";

/** [lld] Index distinct declared results by native source. Null source means any owner.
 * Null result means retention without a declared result constraint. Traverse only
 * the results of the selected owner and the unknown source. Zero ends a chain.
 */
export class NativeLenders {
    private heads: Uint32Vector;
    private links: PairIndex;

    constructor() {
        design();
    }

    add(this: mut<NativeLenders>, owner: DeclarationId | null, result: TypeId | null): void {
        design();
    }

    first(owner: DeclarationId | null): uint32 {
        design();
    }

    next(link: uint32): uint32 {
        design();
    }

    result(link: uint32): TypeId | null {
        design();
    }
}

export class Members {
    nativeLenders: NativeLenders | null;
    scalarCalls: ScalarCalls;
    contracts: Contracts;
    conformance: Conformance;
    storage: Storage;
    asts: AstTypes;

    constructor() {
        design();
    }
}

export class Headers {
    private table: mut<Types, types>;
    private formation: mut<SignatureFormation, formation>;
    private declarations: mut<Declarations, rows>;
    private members: mut<Members, members>;
    claims: mut<List<ThreadClaim>, claims>;

    constructor(
        types: mut<Types>,
        rows: mut<Declarations>,
        formation: mut<SignatureFormation>,
        members: mut<Members>,
        claims: mut<List<ThreadClaim>>,
    ) {
        design();
    }

    publishLenders(this: mut<Headers>, lenders: owned<NativeLenders>): void {
        design();
    }

    lenders(): borrow<NativeLenders | null, this> {
        design();
    }

    substitutionMark(this: mut<Headers>): SubstitutionMark {
        design();
    }
    keepSubstitutions(this: mut<Headers>, mark: SubstitutionMark): void {
        design();
    }
    rewindSubstitutions(this: mut<Headers>, mark: SubstitutionMark): void {
        design();
    }

    module(id: DeclarationId): uint32 | null {
        design();
    }
    answer(this: mut<Headers>, id: DeclarationId, term: TypeId): void {
        design();
    }

    term(id: DeclarationId): TypeId | null {
        design();
    }

    scalar(position: uint32): NumericBits | null {
        design();
    }

    learn(this: mut<Headers>, node: NodeId, term: TypeId): void {
        design();
    }
    learned(node: NodeId): TypeId | null {
        design();
    }
    refuseAnswer(this: mut<Headers>, node: NodeId): void {
        design();
    }
    unanswered(node: NodeId): boolean {
        design();
    }

    hasAnnotationWork(): boolean {
        design();
    }
    annotationMark(): uint32 {
        design();
    }
    rewindAnnotations(this: mut<Headers>, mark: uint32): void {
        design();
    }
    // [lld] Prepare each explicit input of a type-position call as a normal call argument.
    callInputs(this: mut<Headers>, bindings: Bindings, site: NodeId, reports: mut<Reports>): boolean {
        design();
    }

    inputs(root: NodeId): uint32 {
        design();
    }
    input(root: NodeId, position: uint32): NodeId {
        design();
    }
    resolve(
        this: mut<Headers>,
        bindings: Bindings,
        root: NodeId,
        terms: TypeList,
        reports: mut<Reports>,
    ): List<Application | ConstructorUse> | null {
        design();
    }

    valueRequirement(declaration: DeclarationId, position: uint32): ValuePosition | null {
        design();
    }

    requireInput(this: mut<Headers>, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        design();
    }

    implementationDomains(this: mut<Headers>, syntax: Syntax, reports: mut<Reports>): boolean {
        design();
    }

    finishRequirements(this: mut<Headers>, reports: mut<Reports>): boolean {
        design();
    }

    bind(
        this: mut<Headers>,
        declaration: DeclarationId,
        argumentsList: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        design();
    }

    complete(this: mut<Headers>, inputs: Omitted, actuals: mut<TypeList>, reports: mut<Reports>, site: Span): boolean {
        design();
    }

    actuals(this: mut<Headers>, syntax: Syntax, application: Application, reports: mut<Reports>): TypeList | null {
        design();
    }

    // [lld] Form the same whole head for a named argument and a nominal
    // [lld] proposal. Abstract the declaration on demand, never the observed arguments.
    constructorOf(
        this: mut<Headers>,
        bindings: Bindings,
        owner: DeclarationId,
        written: NodeId,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    constructorNamed(this: mut<Headers>, bindings: Bindings, written: NodeId, reports: mut<Reports>): TypeId | null {
        design();
    }

    answers(
        this: mut<Headers>,
        declaration: DeclarationId,
        argumentsList: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        design();
    }

    receiver(this: mut<Headers>, type: TypeId, reports: mut<Reports>, site: Span): Environment | null {
        design();
    }

    // [lld] Apply the constructor with the same substitutions as an ordinary written application.
    openConstructor(
        this: mut<Headers>,
        constructor: TypeId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        design();
    }

    project(
        this: mut<Headers>,
        environment: Environment,
        type: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        design();
    }

    scalarCalls(): borrow<ScalarCalls> {
        design();
    }
    editScalarCalls(this: mut<Headers>): mut<ScalarCalls> {
        design();
    }
    // [lld] Resolve lexical assumptions at a use, preserving an explicit inner proof scope.
    scopeAt(bindings: Bindings, site: NodeId): ScopeId | null {
        design();
    }

    subjectAt(bindings: Bindings, site: NodeId, subject: Subject): Subject {
        design();
    }

    types(): borrow<Types> {
        design();
    }
    editTypes(this: mut<Headers>): mut<Types> {
        design();
    }
    at(id: DeclarationId): Header | null {
        design();
    }
    contained(this: mut<Headers>, bindings: Bindings, reports: mut<Reports>): boolean {
        design();
    }

    typeAt(node: NodeId): TypeId | null {
        design();
    }

    leadsToAst(this: mut<Headers>, bindings: Bindings, type: TypeId): boolean {
        design();
    }

    loanAccess(node: NodeId): ResultMode {
        design();
    }
    parameterAccess(syntax: Syntax, parameter: NodeId): PassingMode {
        design();
    }

    resultContract(
        this: mut<Headers>,
        header: CallableHeader,
        constructed: TypeId | null,
        site: Span,
        reports: mut<Reports>,
    ): CallableHeader | null {
        design();
    }

    arrow(
        this: mut<Headers>,
        bindings: Bindings,
        node: NodeId,
        parameters: ParameterList,
        result: TypeId,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    inferredArrow(
        this: mut<Headers>,
        bindings: Bindings,
        node: NodeId,
        parameters: ParameterList,
        result: TypeId,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    sendable(syntax: Syntax, subject: Subject, reports: mut<Reports>, site: Span): boolean {
        design();
    }

    requireThread(this: mut<Headers>, syntax: Syntax, claim: ThreadClaim, reports: mut<Reports>): boolean {
        design();
    }

    threadNeeds(
        syntax: Syntax,
        subject: Subject,
        capability: ThreadCapability,
        reports: mut<Reports>,
        site: Span,
    ): ThreadNeeds {
        design();
    }

    readOperator(write: DeclarationId): DeclarationId | null {
        design();
    }

    claimMark(): uint32 {
        design();
    }
    rewindClaims(this: mut<Headers>, mark: uint32): void {
        design();
    }

    claimed(syntax: Syntax, claim: ThreadClaim, reports: mut<Reports>): IdList<Declaration> {
        design();
    }

    dropHook(id: DeclarationId): DeclarationId | null {
        design();
    }
    requiresFinish(id: DeclarationId): boolean {
        design();
    }

    claimant(type: TypeId): TypeId {
        design();
    }

    claimCount(type: TypeId): uint32 {
        design();
    }

    claim(type: TypeId, slot: uint32): Contract {
        design();
    }

    bound(head: NodeId): Contract {
        design();
    }

    operatorCandidates(
        this: mut<Headers>,
        bindings: Bindings,
        use: OperatorUse,
        reports: mut<Reports>,
    ): List<OperatorEvidence> {
        design();
    }

    witness(
        this: mut<Headers>,
        actual: TypeId,
        owner: DeclarationId,
        inputs: TypeList,
        site: Span,
        reports: mut<Reports>,
    ): NodeId | null {
        design();
    }

    shows(this: mut<Headers>, type: TypeId, seen: TypeId, site: Span, reports: mut<Reports>): NodeId | null {
        design();
    }

    offered(this: mut<Headers>, type: TypeId, owner: DeclarationId, site: Span, reports: mut<Reports>): Offered {
        design();
    }

    implementation(head: NodeId, required: DeclarationId): DeclarationId | null {
        design();
    }

    receiverAccess(id: DeclarationId): PassingMode | null {
        design();
    }

    openResult(id: DeclarationId): boolean {
        design();
    }

    returnCount(id: DeclarationId): uint32 {
        design();
    }
    returnAt(id: DeclarationId, position: uint32): ReturnSource {
        design();
    }

    parameter(id: DeclarationId, position: uint32): Input {
        design();
    }

    bodyResult(id: DeclarationId): TypeId | null {
        design();
    }

    canInstall(bindings: Bindings, id: DeclarationId): boolean {
        design();
    }

    canReport(bindings: Bindings, id: DeclarationId): boolean {
        design();
    }

    canFrame(bindings: Bindings, id: DeclarationId): boolean {
        design();
    }

    hasBody(bindings: Bindings, id: DeclarationId): boolean {
        design();
    }

    runs(bindings: Bindings, id: DeclarationId): boolean {
        design();
    }

    contract(this: mut<Headers>, rules: owned<ExternalRules>): RulesId {
        design();
    }
    rules(id: owned<RulesId>): borrow<ExternalRules> {
        design();
    }
    completeRules(this: mut<Headers>, id: RulesId, effects: OperationRule): void {
        design();
    }

    split(this: mut<Headers>, id: RulesId, places: owned<List<Place>>): void {
        design();
    }
    placeCount(id: RulesId): uint32 {
        design();
    }
    place(id: RulesId, index: uint32): Place {
        design();
    }

    applied(rules: RulesId, owner: uint32, actuals: uint32): RulesId | null {
        design();
    }
    apply(this: mut<Headers>, rules: RulesId, owner: uint32, actuals: uint32, closed: owned<ExternalRules>): RulesId {
        design();
    }

    resolveComponent(
        this: mut<Headers>,
        bindings: Bindings,
        type: TypeId,
        field: DeclarationId,
        site: Span,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    received(this: mut<Headers>, type: TypeId, written: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        design();
    }

    component(type: TypeId, field: DeclarationId): TypeId | null {
        design();
    }
}
