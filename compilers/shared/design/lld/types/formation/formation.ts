import type { ScalarSet } from "../builtins/open-numbers.js";
/** [lld]
 * Data and work: `Types` owns the arena, canonical keys and primitive identities, and gives the members of a union
 * Excludes: interpreting annotations
 * Intern each predicate form in its own index. Use the type identity, capability
 * declaration or ordered term sequence as the key. Do not encode another predicate tag.
 * Intern predicate trees, constructor abstractions, applications and static
 * terms in the existing type arena. Arity comes from the remaining entries.
 * Use domain plus exact payload for a closed static. Text uses its decoded
 * content, char a single scalar. An extent has the uint32 domain. Reject
 * any non-type position before layout. Calculations record requests separately.
 */

import { Equations } from "./equations.js";
import type { Predicate } from "../rows/type-rows.js";
import { design } from "../../design.js";
import type { HiddenStorage, NativeSlots } from "../../source/facts.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NumericDomain, ThreadCapability, TransferCapability } from "../../names/declarations/standard.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { TypeBounds } from "./bounds.js";
import { type Kind } from "../domains/domains.js";
import { Carrier } from "../rows/carrier.js";
import { Calculations, type Environment } from "../rows/environments.js";
import { OriginLayouts, type ResultBinding, type ResultBindingId, type ResultMode } from "../rows/origins.js";
import { type FieldNames, type RecordFields } from "../rows/records.js";
import { type RecordNames, type StepId } from "../domains/steps.js";
import {
    ConstructorType,
    type SelectedCall,
    StaticCalculation,
    TypeRow,
    Variable,
    type Input,
    type ParameterList,
    type PassingMode,
    type TypeId,
    type TypeList,
    type TypeRange,
} from "../rows/type-rows.js";
import { Scalar } from "../domains/value.js";
import { QuotedArguments } from "./quotations.js";

import { AliasUses } from "./alias-uses.js";

export class Types {
    aliasUses: AliasUses;
    bounds: TypeBounds;
    layouts: OriginLayouts;
    quoted: QuotedArguments;
    equations: Equations;
    calculations: Calculations;

    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(id: TypeId): borrow<TypeRow, this> {
        design();
    }
    /** [lld] Use the kind of the representation for physical layout and display only. */
    storageKind(id: TypeId): Kind {
        design();
    }

    kind(id: TypeId): Kind {
        design();
    }
    patterned(type: TypeId): boolean {
        design();
    }
    open(type: TypeId): boolean {
        design();
    }
    numericDomain(type: TypeId): NumericDomain {
        design();
    }
    // Use the same loanless parameters as the declared layouts when projecting open types.
    arbitrary(type: TypeId): boolean {
        design();
    }

    declareSelf(this: mut<Types>, contract: DeclarationId): TypeId {
        design();
    }

    selfOwner(id: TypeId): DeclarationId {
        design();
    }

    resultBindingId(id: TypeId): ResultBindingId {
        design();
    }
    resultBinding(id: owned<TypeId>): borrow<ResultBinding> {
        design();
    }
    hasBinding(id: ResultBindingId): boolean {
        design();
    }
    binding(id: owned<ResultBindingId>): borrow<ResultBinding> {
        design();
    }
    ownedBinding(): ResultBindingId {
        design();
    }
    internBinding(this: mut<Types>, binding: owned<ResultBinding>): ResultBindingId {
        design();
    }
    resultType(id: TypeId): TypeId {
        design();
    }
    domain(id: TypeId): uint32 {
        design();
    }
    parameterCount(id: TypeId): uint32 {
        design();
    }
    hasNonReadInput(id: TypeId): boolean {
        design();
    }
    input(id: TypeId, position: uint32): Input {
        design();
    }
    parameterAccess(id: TypeId, position: uint32): PassingMode {
        design();
    }
    parameterType(id: TypeId, position: uint32): TypeId {
        design();
    }

    existingPrimitive(kind: Kind): TypeId {
        design();
    }

    // [lld] The result kind includes forwarded condition parameters and abstract applications.
    condition(type: TypeId): boolean {
        design();
    }

    predicate(this: mut<Types>, condition: Predicate): TypeId {
        design();
    }

    /** [lld] Only a known true answer discharges a required boolean calculation. */
    satisfied(term: TypeId): boolean {
        design();
    }

    /** [lld] Intern by base, full selection and ordered typed inputs.
     * Keep the selection's receiver and actuals in the openness and key.
     * Never include a source alias, site or supplied run-time value.
     */
    refined(this: mut<Types>, base: TypeId, call: SelectedCall, inputs: TypeRange): TypeId {
        design();
    }

    /** [lld] Return the direct base of a Refinement and every other id
     * unchanged. Use for storage and authorized base reads only. Never recurse
     * through a signature, aggregate, instance key or choice of arms.
     */
    hasRefinements(): boolean {
        design();
    }

    representation(id: TypeId): TypeId {
        design();
    }

    /** [lld] Form the result of an authorized scalar read. Return a primitive
     * unchanged, use representation for a closed refinement and intern
     * a projection for an open subject. Reading a projection twice is
     * identical to reading it once.
     */
    baseOf(this: mut<Types>, subject: TypeId): TypeId {
        design();
    }

    primitive(this: mut<Types>, kind: Kind): TypeId {
        design();
    }
    computation(this: mut<Types>, calculation: StaticCalculation): TypeId {
        design();
    }

    /** [lld] The finite checked scalar domain of this term, or null when
     * not restricted to scalars. Do not infer a domain from actual callers. */
    scalars(type: TypeId): ScalarSet | null {
        design();
    }
    /** [lld] The allowed primitive representations, without narrowing the nominal domain of the parameter. */
    scalarBases(type: TypeId): ScalarSet | null {
        design();
    }

    staticDomain(term: TypeId): TypeId | null {
        design();
    }

    staticValue(term: TypeId): Scalar | string {
        design();
    }

    constant(this: mut<Types>, value: Scalar | string): TypeId {
        design();
    }

    wildcard(this: mut<Types>): TypeId {
        design();
    }

    constructorArity(type: TypeId): uint32 {
        design();
    }

    // Intern by relative binder depth and remaining argument position.
    boundEntry(this: mut<Types>, depth: uint32, position: uint32): TypeId {
        design();
    }

    constructorType(this: mut<Types>, owner: DeclarationId, entries: TypeRange, template: TypeId): TypeId {
        design();
    }

    constructorInfo(type: TypeId): ConstructorType {
        design();
    }

    // [lld] Reserve a fresh equation head before reading any recursive use.
    equation(this: mut<Types>, owner: DeclarationId, inputs: TypeRange): TypeId {
        design();
    }

    application(this: mut<Types>, head: TypeId, argumentsList: TypeList): TypeId {
        design();
    }

    /** [lld] Look up the canonical union of the alternatives, including the singleton case.
     * Return null if it was never formed. Do not add a type during publication. */
    knownUnion(items: TypeList): TypeId | null {
        design();
    }

    /** [lld] Register a successful constructor opening by the exact constructor
     * and the ordered argument domain. Record only closed applications with a
     * closed result. The same application must have the same result in all scopes. */
    recordOpening(this: mut<Types>, head: TypeId, inputs: TypeRange, result: TypeId): void {
        design();
    }

    /** [lld] Look up an existing application of the same constructor with
     * these substituted children. For an abstract application substitute
     * the head as well. For a concrete constructor use its recorded opening.
     * Return null for an absent opening. For a signature, head is the substituted result.
     * Keep its parameter modes, result binding and value contract in
     * the identity. A bare callable cannot answer a qualified one.
     * Use normal union order. Never add a type or evaluate
     * a function when the matching type is absent. */
    existing(type: TypeId, head: TypeId | null, items: TypeList): TypeId | null {
        design();
    }
    applicationHead(type: TypeId): TypeId {
        design();
    }

    parameter(this: mut<Types>, declaration: DeclarationId, position: uint32): TypeId {
        design();
    }
    parameterAt(declaration: DeclarationId, position: uint32): TypeId | null {
        design();
    }

    asked(this: mut<Types>, declaration: DeclarationId, position: uint32): TypeId {
        design();
    }

    variable(id: TypeId): Variable {
        design();
    }

    internSequence(this: mut<Types>, items: TypeList): uint32 {
        design();
    }

    extendSequence(this: mut<Types>, prefix: uint32, type: TypeId): uint32 {
        design();
    }

    receiverEnvironment(this: mut<Types>, receiver: TypeId): Environment {
        design();
    }

    environment(this: mut<Types>, owner: DeclarationId, argumentsList: TypeList, self: TypeId | null): Environment {
        design();
    }

    bodyEnvironment(this: mut<Types>, owner: DeclarationId, values: TypeList): Environment {
        design();
    }

    answers(this: mut<Types>, owner: DeclarationId, argumentsList: TypeList): Environment {
        design();
    }

    substitutionArgument(environment: Environment, position: uint32): TypeId {
        design();
    }

    hasContracts(): boolean {
        design();
    }
    baseType(type: TypeId): TypeId {
        design();
    }
    callableOnce(type: TypeId): boolean {
        design();
    }
    threadQualified(type: TypeId, capability: ThreadCapability): boolean {
        design();
    }

    qualify(this: mut<Types>, type: TypeId, sends: boolean, shares: boolean, once: boolean): TypeId {
        design();
    }

    callable(this: mut<Types>, parameters: ParameterList, result: TypeId, binding: ResultBindingId): TypeId {
        design();
    }

    library(this: mut<Types>, kind: Kind, actuals: TypeList): TypeId {
        design();
    }

    nativeKey(type: TypeId, mode: ResultMode, slots: NativeSlots): boolean {
        design();
    }

    carrier(type: TypeId): Carrier | null {
        design();
    }

    extent(type: TypeId): TypeId {
        design();
    }

    emptyExtent(term: TypeId): boolean {
        design();
    }

    size(term: TypeId): uint32 | null {
        design();
    }

    projectsStorage(type: TypeId): boolean {
        design();
    }

    nominal(this: mut<Types>, declaration: DeclarationId, actuals: TypeList, kind: Kind): TypeId {
        design();
    }

    /** [lld] Return the interface type of a checked implementation by its interned argument sequence. */
    declaredInterface(declaration: DeclarationId, actuals: TypeRange): TypeId {
        design();
    }

    specializedStorage(type: TypeId): boolean {
        design();
    }

    nextStorageInstance(this: mut<Types>): TypeId | null {
        design();
    }

    nominalCapability(id: TypeId): TransferCapability | null {
        design();
    }

    hiddenArgument(id: TypeId, slot: uint32): HiddenStorage | null {
        design();
    }

    nominalOwner(id: TypeId): DeclarationId {
        design();
    }

    list(this: mut<Types>, items: TypeList): TypeRange {
        design();
    }

    actuals(id: TypeId): TypeRange {
        design();
    }

    applied(id: TypeId): boolean {
        design();
    }

    argumentCount(id: TypeId): uint32 {
        design();
    }
    argument(id: TypeId | TypeRange, position: uint32): TypeId {
        design();
    }

    record(this: mut<Types>, fields: RecordFields, reports: mut<Reports>, span: Span): TypeId | null {
        design();
    }

    declareRecord(this: mut<Types>, site: NodeId, fields: FieldNames, reports: mut<Reports>, span: Span): boolean {
        design();
    }

    stepNames(step: StepId): RecordNames | null {
        design();
    }

    stepName(step: StepId): string | null {
        design();
    }

    setPosition(names: RecordNames, name: string): uint32 | null {
        design();
    }

    recordOf(this: mut<Types>, names: RecordNames, types: TypeList): TypeId {
        design();
    }

    recordNames(id: TypeId): borrow<RecordNames, this> {
        design();
    }
    fieldAccess(record: TypeId, position: uint32): PassingMode {
        design();
    }
    fieldName(record: TypeId, position: uint32): string {
        design();
    }
    fieldPosition(record: TypeId, name: string): uint32 | null {
        design();
    }

    alternativeCount(id: TypeId): uint32 {
        design();
    }

    alternative(id: TypeId, position: uint32): TypeId {
        design();
    }

    memberCount(id: TypeId): uint32 {
        design();
    }
    member(id: TypeId, position: uint32): TypeId {
        design();
    }

    /**
     * The same union without `null`. The union itself if it has no `null`, if only one other member remains, or if the
     * program has no such type. Adds no type.
     */
    withoutAbsence(id: TypeId): TypeId {
        design();
    }

    partCount(id: TypeId): uint32 {
        design();
    }

    part(id: TypeId, position: uint32): TypeId {
        design();
    }

    union(this: mut<Types>, members: TypeList, reports: mut<Reports>, span: Span): TypeId | null {
        design();
    }

    sortedUnion(this: mut<Types>, unique: TypeList): TypeId {
        design();
    }
}
