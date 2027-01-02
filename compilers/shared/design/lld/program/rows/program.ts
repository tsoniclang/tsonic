import type { NumericOperator } from "../../syntax/tokens/operators.js";
/** [lld]
 * Retain the first local spelling per importing module and source declaration, replacing an unrenamed import only with an explicit rename. Index closed imported aliases by type. All queries are optional. A closed alias precedes a nominal fallback. A missing import contributes no name.
 * Owns: `ProgramRows`, which are filled once, and `Program`, which supplies closed layout facts to the type store and
 *   takes ownership of the rows. `findRuntime(instance, module, name)` looks up one installed function in those rows.
 *   Repeated paths to the same instance agree. Absence and distinct answers give null.
 * After layouts settle, close native bounds once per type and capability. Read the signature
 * premises and the actual closed fields. Never derive a new permission from a representation.
 * Refuse a duplicate class, form, record, interface or cleanup key before it creates an unindexed row.
 * Excludes: Checking a driver or broker signature
 * Expose the closed result and existing selected targets only. A writer sees neither a deferred
 * requirement nor pending evaluation through the program interface.
 */

import { design } from "../../design.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { Driver, EntryPoints } from "./driver.js";
import { PackedStorage, type AddressDemand } from "./packed.js";
import type { PackedPlacement } from "../../core/storage/packed.js";
import type { ThreadPromise } from "../../types/formation/bounds.js";
import { Attributes } from "./attributes.js";
import { Kernels } from "./kernels.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { PassingMode, TypeId, TypeRange } from "../../types/rows/type-rows.js";
import { Table } from "../../base/identity/table.js";
import type { ChangedElement, Constant, ConstantId, SymbolicValue } from "../../core/storage/constant.js";
import type { Delivery } from "../../core/storage/delivery.js";
import type { Closure, Instance } from "../../core/bodies/function.js";
import {
    type ClassForm,
    type ClassLayout,
    type Cleanup,
    type CleanupPart,
    type EndKind,
    type Field,
    type InterfaceLayout,
    type RecordLayout,
    type Requirement,
} from "../../core/storage/layout.js";
import type { Run, ProgramPool } from "../../core/storage/run.js";
import type { Input } from "../../core/storage/signature.js";
import type {
    ClosureKey,
    DeliveryKey,
    ExternalKey,
    InstanceId,
    InstanceKey,
    ModuleConstantKey,
} from "../../core/storage/key.js";
import { Pool } from "../../core/storage/pool.js";
import type { Origin } from "../../core/storage/origin.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { sendable, shareable, type ThreadCapability } from "../../names/declarations/standard.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Lines, Position } from "../../source/position.js";
import type { ModuleId, ModuleKey } from "../../source/project.js";
import type { Node } from "../../syntax/nodes/node.js";
import { Descriptions } from "../../types/rows/described.js";
import type { Types } from "../../types/formation/formation.js";
import { Comments, type CommentGroup } from "./comments.js";
import { type Entry, type ExportedAlias, type External, type Module, type ModuleConstant, Site } from "./boundary.js";

/** [lld] An authored name for a closed class or structural type, with its declaration for file placement. */
/** [lld]
 * The written method declaration before interface or method substitution.
 * The receiver is separate from the signature inputs. A missing receiver
 * stays absent. The signature retains passing modes and result origins.
 */
/** [lld] Keep claims in declaration form, before applications. Methods follow the
 * member order of the static contract. A missing answer cannot prove uniformity.
 * Keep the declaration of the method, never a request index from verification.
 * Null evidence for an effect requires the target to cover both possibilities. */
/** [lld] A field as checked at its declaration, with no application or layout id. */
export class DeclaredField {
    readonly declaration: DeclarationId;
    readonly name: string;
    readonly type: TypeId;
    readonly content: PassingMode;
    readonly frozen: boolean;
    readonly restricted: boolean;
    constructor(
        declaration: DeclarationId,
        name: owned<string>,
        type: TypeId,
        content: PassingMode,
        frozen: boolean,
        restricted: boolean,
    ) {
        design();
    }
}

export class MemberProof implements ImplicitlyCopyable {
    readonly method: DeclarationId;
    readonly waits: boolean;
    readonly executor: boolean | null;
    constructor(method: DeclarationId, waits: boolean, executor: boolean | null) {
        design();
    }
}

/** [lld] One checked winner for one complete substitution. Keep the signature
 * even when no executable instance is demanded. */
export class OverloadProof implements ImplicitlyCopyable {
    readonly proof: MemberProof;
    readonly members: TypeRange;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly signature: TypeId;
    constructor(proof: MemberProof, members: TypeRange, owner: TypeId | null, actuals: TypeRange, signature: TypeId) {
        design();
    }
}

/** [lld] A binary operator declared on a class can satisfy a slot structurally
 * even if no instance ever uses it and there is no explicit implements clause. */
export class BinaryMethod implements ImplicitlyCopyable {
    readonly operator: NumericOperator;
    readonly proof: MemberProof;

    constructor(operator: NumericOperator, proof: MemberProof) {
        design();
    }
}

export class Implementation {
    readonly receiver: TypeId;
    readonly contract: DeclarationId;
    readonly actuals: TypeRange;
    readonly methods: List<MemberProof | null>;
    constructor(
        receiver: TypeId,
        contract: DeclarationId,
        actuals: TypeRange,
        methods: owned<List<MemberProof | null>>,
    ) {
        design();
    }
}

export class DeclaredSignature implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly receiver: PassingMode | null;

    constructor(type: TypeId, receiver: PassingMode | null) {
        design();
    }
}

export class StaticMember implements ImplicitlyCopyable {
    readonly operator: NumericOperator | null;
    readonly declaration: DeclarationId;
    readonly name: string;
    readonly receiver: PassingMode | null;
    readonly signature: TypeId;

    constructor(
        declaration: DeclarationId,
        name: owned<string>,
        receiver: PassingMode | null,
        signature: TypeId,
        operator: NumericOperator | null,
    ) {
        design();
    }
}

/** [lld]
 * Keep the interface's own SelfType as type. Its owner declares the
 * parameters used in the ordered open member signatures. Self is distinct
 * from a nominal application. No delivery or runtime layout is necessary.
 */
export class StaticContract {
    readonly type: TypeId;
    readonly name: string;
    readonly members: List<StaticMember>;

    constructor(type: TypeId, name: owned<string>, members: owned<List<StaticMember>>) {
        design();
    }
}

export class AliasName implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly exported: boolean;
    constructor(type: TypeId, declaration: DeclarationId, exported: boolean) {
        design();
    }
}

/** [lld] One selected local spelling. Only an explicit rename in the importing file sets renamed. */
export class LocalSpelling implements ImplicitlyCopyable {
    readonly text: string;
    readonly renamed: boolean;

    constructor(text: owned<string>, renamed: boolean) {
        design();
    }
}

export class ProgramRows {
    plainJob: InstanceId | null;
    freshJob: InstanceId | null;
    /** [lld] Entry consuming a receiver-bound job on its own thread, only with a registered worker. */
    scopedJob: InstanceId | null;
    // BodyList numbers tied to the program thread by the completed verification.
    programThread: Uint32Vector;
    modules: Table<ModuleKey, Module>;
    comments: Comments;
    /** [lld] Extra verification only for a chosen generic form whose joined obligations
     * are absent from the representative. Index by application and path in Template.whole. Zero is the host. */
    written: Arena<Verified>;
    writtenAt: PairIndex;
    /** [lld] A closed application names its shared proof, including when another application
     * supplied the complete proof. Lookup of a path uses this name and the original path. */
    implementations: List<Implementation>;
    operators: List<BinaryMethod>;
    /** [lld] All proved scalar winners by lexical site and open signature.
     * An unused winner contributes to effects without selecting its body. */
    overloadSites: PairIndex;
    overloads: List<List<OverloadProof>>;
    hooks: PairIndex;
    hookProofs: List<MemberProof>;
    cloneMethods: PairIndex;
    enclosing: PairIndex;
    receiverAliases: PairIndex;
    /** [lld] Store the receiver separately from the signature's ordinary arguments. */
    /** [lld] The final symbolic proof owns one constant table across all its definitions.
     * Bind only the literals of joined forms, once each. Ordinary constants get program
     * ids. An open value crosses by value, never as an executable id. */
    bindLiteral(this: mut<ProgramRows>, original: ConstantId, value: ConstantId | SymbolicValue): void {
        design();
    }

    writtenLiteral(original: ConstantId): ConstantId | SymbolicValue {
        design();
    }

    recordSignature(this: mut<ProgramRows>, method: DeclarationId, type: TypeId, receiver: PassingMode | null): void {
        design();
    }

    declaredSignature(method: DeclarationId): DeclaredSignature {
        design();
    }
    fieldOwners: PairIndex;
    /** [lld] Declaring classes whose generated copy reads their owned fields. */
    fieldCopies: PairIndex;
    /** [lld] Checked open record sources and their anonymous covering layouts, used only for representation. */
    recordPatterns: PairIndex;
    fieldDeclarations: List<List<DeclaredField>>;
    proofOf: PairIndex;
    /** [lld] One entry per published application missing direct template correspondence.
     * Key by instance and zero. Count distinct entries and count each reason bit separately. */
    omissions: PairIndex;
    instances: Table<InstanceKey, Instance>;
    closures: Table<ClosureKey, Closure>;
    deliveries: Table<DeliveryKey, Delivery>;
    externals: Table<ExternalKey, External>;
    moduleConstants: Table<ModuleConstantKey, ModuleConstant>;
    constants: Arena<Constant>;
    changes: Arena<ChangedElement>;
    classes: Arena<ClassLayout>;
    records: Arena<RecordLayout>;
    interfaces: Arena<InterfaceLayout>;
    requirements: Arena<Requirement>;
    cleanups: Arena<Cleanup>;
    fields: Arena<Field>;
    parts: Arena<CleanupPart>;
    inputs: Arena<Input>;
    entries: Arena<Entry>;
    aliases: Arena<ExportedAlias>;
    /** [lld] Naming candidates only. These confer no public visibility. */
    aliasNames: Arena<AliasName>;
    pool: Pool<ProgramPool>;
    descriptions: Descriptions;

    constructor() {
        design();
    }

    addLibraryRoot(this: mut<ProgramRows>, id: ModuleId): void {
        design();
    }
    libraryRoot(id: ModuleId): boolean {
        design();
    }

    indexed(): boolean {
        design();
    }

    /** [lld] Only an exact renaming at the given method. */
    receiverParameter(method: DeclarationId, parameter: TypeId): TypeId | null {
        design();
    }

    classDeclaration(owner: DeclarationId): ClassForm | null {
        design();
    }

    addForm(this: mut<ProgramRows>, owner: DeclarationId, form: ClassForm): void {
        design();
    }

    addClass(this: mut<ProgramRows>, layout: ClassLayout): void {
        design();
    }

    addRecord(this: mut<ProgramRows>, layout: RecordLayout): void {
        design();
    }

    addInterface(this: mut<ProgramRows>, layout: InterfaceLayout): void {
        design();
    }

    addCleanup(this: mut<ProgramRows>, cleanup: Cleanup): void {
        design();
    }

    nativeArguments(this: mut<ProgramRows>, types: Types, owner: DeclarationId, actuals: TypeRange): void {
        design();
    }

    requestBound(this: mut<ProgramRows>, type: TypeId, capability: ThreadCapability): void {
        design();
    }

    closeThreadBounds(this: mut<ProgramRows>, types: Types): void {
        design();
    }

    requested(type: TypeId, capability: ThreadCapability): boolean {
        design();
    }

    addEvidence(this: mut<ProgramRows>, type: TypeId, copies: boolean, implicit: boolean): void {
        design();
    }

    hasEvidence(type: TypeId): boolean {
        design();
    }

    layoutCopies(type: TypeId): boolean {
        design();
    }
    implicit(type: TypeId): boolean {
        design();
    }

    /** [lld] Keep the first explicit rename, or the first named import when none is renamed. */
    addImport(
        this: mut<ProgramRows>,
        from: ModuleId,
        declaration: Origin | TypeId,
        text: string,
        renamed: boolean,
    ): void {
        design();
    }

    /** [lld] Read the chosen spelling and its rename flag together from the direct key. */
    imported(from: ModuleId, declaration: Origin | TypeId): LocalSpelling | null {
        design();
    }

    /** [lld] Retain the binder of a generic routine by the same definition node published as its instance origin. Never recover it by spelling. */
    addGeneric(this: mut<ProgramRows>, site: Id<Node>, owner: DeclarationId): void {
        design();
    }

    sourceOwner(id: InstanceId): DeclarationId | null {
        design();
    }

    recordFailure(this: mut<ProgramRows>, method: DeclarationId, failure: boolean | null): void {
        design();
    }

    /** [lld] A hook belongs to the class declaration independently of which instances are selected. */
    hook(owner: DeclarationId): MemberProof | null {
        design();
    }
    failure(method: DeclarationId): boolean | null {
        design();
    }

    /** [lld] Index one completed contract by interface declaration, including those never used as runtime values. */
    addContract(this: mut<ProgramRows>, owner: DeclarationId, contract: owned<StaticContract>): void {
        design();
    }

    contract(owner: DeclarationId | null): borrow<StaticContract | null, this> {
        design();
    }

    /** [lld] Keep parameter spellings by their declared type variable, independently of concrete arguments. */
    addParameter(this: mut<ProgramRows>, type: TypeId, name: string): void {
        design();
    }
    parameterName(type: TypeId): string | null {
        design();
    }
    addName(this: mut<ProgramRows>, declaration: DeclarationId, name: string, origin: Origin | null): void {
        design();
    }

    declarationOrigin(declaration: DeclarationId): Origin | null {
        design();
    }

    nameOfDeclaration(declaration: DeclarationId): borrow<string, this> {
        design();
    }

    classLayout(type: TypeId): borrow<ClassLayout | null, this> {
        design();
    }

    className(type: TypeId): borrow<string, this> {
        design();
    }

    shared(type: TypeId): boolean {
        design();
    }

    recordLayout(type: TypeId): borrow<RecordLayout | null, this> {
        design();
    }

    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null {
        design();
    }

    interfaceLayout(type: TypeId): borrow<InterfaceLayout | null, this> {
        design();
    }

    requirementAt(type: TypeId, position: uint32): Id<Requirement> {
        design();
    }

    cleanup(type: TypeId): borrow<Cleanup | null, this> {
        design();
    }
}

/** [lld] Carry one project's immutable proof and its separately advancing allocation source together. */
export class Assembly {
    /** [lld] All queries and selections borrow the same closed program. */
    readonly program: Program;
    /** [lld] Only fresh body ownership consumes a serial. Never clone or reset the source. */
    stamps: BodyStamps;

    /** [lld] Assembly transfers the original counter after the last build loan ends. */
    constructor(program: owned<Program>, stamps: owned<BodyStamps>) {
        design();
    }
}

export class Program {
    kernels: Kernels;
    attributes: Attributes;
    placements: PackedStorage;
    readonly types: Types;
    readonly rows: ProgramRows;
    readonly main: InstanceId | null;
    readonly driverRoots: Driver;

    constructor(
        types: owned<Types>,
        rows: owned<ProgramRows>,
        sites: owned<Table<Node, Site>>,
        lines: owned<List<Lines>>,
        entry: EntryPoints,
    ) {
        design();
    }

    packed(type: TypeId): borrow<PackedPlacement | null, this> {
        design();
    }
    addressCount(body: uint32): uint32 {
        design();
    }
    address(body: uint32, index: uint32): AddressDemand {
        design();
    }

    at<T>(run: Run<T, ProgramPool>, position: uint32): Id<T> {
        design();
    }
    entry(position: uint32): Entry {
        design();
    }
    alias(position: uint32): ExportedAlias {
        design();
    }
    instance(id: Id<InstanceKey>): borrow<Instance, this> {
        design();
    }
    closure(id: Id<ClosureKey>): borrow<Closure, this> {
        design();
    }
    external(id: Id<ExternalKey>): borrow<External, this> {
        design();
    }
    delivery(id: Id<DeliveryKey>): Delivery {
        design();
    }
    libraryRoot(id: ModuleId): boolean {
        design();
    }
    /** [lld] A generated driver always declares the plain job. Compare its module id even when selection omits the start entry. A program without the wrapper has no such module. */
    driverModule(id: ModuleId): boolean {
        design();
    }
    module(id: Id<ModuleKey>): Module {
        design();
    }
    constant(id: Id<ModuleConstantKey>): ModuleConstant {
        design();
    }
    value(id: Id<Constant>): Constant {
        design();
    }
    component(id: Id<ChangedElement>): ChangedElement {
        design();
    }
    input(id: Id<Input>): Input {
        design();
    }
    field(id: Id<Field>): Field {
        design();
    }
    requirement(id: Id<Requirement>): Requirement {
        design();
    }
    part(id: Id<CleanupPart>): CleanupPart {
        design();
    }
    entries(): uint32 {
        design();
    }
    aliases(): uint32 {
        design();
    }
    modules(): uint32 {
        design();
    }
    instances(): uint32 {
        design();
    }
    closures(): uint32 {
        design();
    }
    constants(): uint32 {
        design();
    }
    values(): uint32 {
        design();
    }
    deliveries(): uint32 {
        design();
    }
    externals(): uint32 {
        design();
    }

    classForm(type: TypeId): ClassForm | null {
        design();
    }

    classLayout(type: TypeId): borrow<ClassLayout | null, this> {
        design();
    }
    recordLayout(type: TypeId): borrow<RecordLayout | null, this> {
        design();
    }
    interfaceLayout(type: TypeId): borrow<InterfaceLayout | null, this> {
        design();
    }
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null {
        design();
    }
    requirementAt(type: TypeId, position: uint32): Id<Requirement> {
        design();
    }
    /** [lld]
     * Return the selected text and rename flag as one value. A direct closed type alias
     * takes precedence over the class or interface declaration behind it. A re-export
     * alone does not rename a local import. No local spelling is a runtime key.
     */
    importName(from: ModuleId, declaration: Origin | TypeId): LocalSpelling | null {
        design();
    }

    /** [lld]
     * The declaration whose own parameters this function has. Null without any. A target names them and gives them a
     * form through it, and never reads the rows behind it.
     */
    generic(id: InstanceId): DeclarationId | null {
        design();
    }

    /** [lld] Return the source declaration of an instance by its definition node.
     * Include methods without parameters of their own, even on a generic class.
     * Return null if the program has no corresponding source declaration. */
    sourceOwner(id: InstanceId): DeclarationId | null {
        design();
    }

    /** [lld] Read the declaration of a static interface by its owner, including unused members. */
    contract(owner: DeclarationId | null): borrow<StaticContract | null, this> {
        design();
    }
    /** [lld] Is layout evidence present for this type? A name alone need not have it.
     * This question grants no permission to copy. */
    hasEvidence(type: TypeId): boolean {
        design();
    }
    /** [lld] Return the checked clone operator for the named class. Absence says nothing about copy permission. */
    cloneMethod(owner: DeclarationId): DeclarationId | null {
        design();
    }

    /** [lld] The name of a type parameter in the source. Null for any other type. */
    parameterName(type: TypeId): string | null {
        design();
    }

    name(id: DeclarationId): borrow<string, this> {
        design();
    }

    threadBound(type: TypeId): boolean {
        design();
    }

    callableOnce(type: TypeId): boolean {
        design();
    }

    threadQualified(type: TypeId, capability: ThreadCapability): boolean {
        design();
    }

    threadPromise(type: TypeId, capability: ThreadCapability): borrow<ThreadPromise | null, this> {
        design();
    }

    sendable(type: TypeId): boolean {
        design();
    }
    shareable(type: TypeId): boolean {
        design();
    }

    /** [lld] For open types use only the guarantees of the declaration and
     * its bounds. A closed layout must have its checked permission. */
    implicit(type: TypeId): boolean {
        design();
    }

    /** [lld] Use the same distinction for explicit copy permission. */
    copies(type: TypeId): boolean {
        design();
    }

    cleanup(type: TypeId): EndKind {
        design();
    }

    validOrigin(origin: Origin): boolean {
        design();
    }

    /** [lld] Read the source gap and ordered comments at this exact site, or the shared empty group. */
    comments(site: SourceSite): borrow<CommentGroup, this> {
        design();
    }

    site(origin: Origin): Site {
        design();
    }

    position(module: ModuleId, offset: uint32): Position {
        design();
    }
}

/** [lld] A half-open range in the originating package instance and source module. */
export class SourceSite implements ImplicitlyCopyable {
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    /** [lld] Exclusive end in the same source coordinates as start. */
    readonly end: uint32;

    constructor(instance: owned<string>, source: owned<string>, start: uint32, end: uint32) {
        design();
    }
}

export class Refusal implements ImplicitlyCopyable {
    readonly code: string;
    readonly message: string;
    readonly site: SourceSite | null;
    related: SourceSite | null;

    constructor(code: owned<string>, message: owned<string>, site: SourceSite | null) {
        design();
    }
}

/** [lld]
 * Use program.site(origin) and its module for both endpoints, including pattern origins,
 * foreign declarations and inlined operations. Never substitute a caller's end offset.
 */
export function siteOf(program: Program, origin: Origin): SourceSite {
    design();
}
