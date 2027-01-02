import type { NumericOperator } from "../../syntax/tokens/operators.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { Driver, EntryPoints } from "./driver.js";
import { PackedStorage, type AddressDemand } from "./packed.js";
import type { PackedPlacement } from "../../core/storage/packed.js";
import type { ThreadPromise } from "../../types/formation/bounds.js";
import { Attributes } from "./attributes.js";
import { Kernels } from "./kernels.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Arena } from "../../base/identity/arena.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import { kindNominal } from "../../types/domains/domains.js";
import { ThreadParts } from "../../signatures/types/threads.js";
import {
    ClassType,
    InterfaceType,
    type PassingMode,
    type TypeId,
    type TypeRange,
    type TypeRow,
} from "../../types/rows/type-rows.js";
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
    laidOut,
    NoEnd,
    Storage,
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
import { Origin } from "../../core/storage/origin.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { sendable, shareable, type ThreadCapability } from "../../names/declarations/standard.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    Error,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, replaceRow, rowAt, rowCount } from "../../platform/list.js";
import type { Lines, Position } from "../../source/position.js";
import type { ModuleId, ModuleKey } from "../../source/project.js";
import type { Node } from "../../syntax/nodes/node.js";
import { Descriptions } from "../../types/rows/described.js";
import type { Types } from "../../types/formation/formation.js";
import { assumes, explicitCopy, implicitCopy, offersCopy } from "../../types/relations/relations.js";
import { Comments, type CommentGroup } from "./comments.js";
import { type Entry, type ExportedAlias, type External, type Module, type ModuleConstant, Site } from "./boundary.js";

// The rows of a program while it is put together. All lists have the order of the sources.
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
        this.declaration = declaration;
        this.name = move(name);
        this.type = type;
        this.content = content;
        this.frozen = frozen;
        this.restricted = restricted;
    }
}

export class MemberProof implements ImplicitlyCopyable {
    readonly method: DeclarationId;
    readonly waits: boolean;
    readonly executor: boolean | null;
    constructor(method: DeclarationId, waits: boolean, executor: boolean | null) {
        this.method = method;
        this.waits = waits;
        this.executor = executor;
    }
}

export class OverloadProof implements ImplicitlyCopyable {
    readonly proof: MemberProof;
    readonly members: TypeRange;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly signature: TypeId;
    constructor(proof: MemberProof, members: TypeRange, owner: TypeId | null, actuals: TypeRange, signature: TypeId) {
        this.proof = proof;
        this.members = members;
        this.owner = owner;
        this.actuals = actuals;
        this.signature = signature;
    }
}

export class BinaryMethod implements ImplicitlyCopyable {
    readonly operator: NumericOperator;
    readonly proof: MemberProof;

    constructor(operator: NumericOperator, proof: MemberProof) {
        this.operator = operator;
        this.proof = proof;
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
        this.receiver = receiver;
        this.contract = contract;
        this.actuals = actuals;
        this.methods = move(methods);
    }
}

export class DeclaredSignature implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly receiver: PassingMode | null;

    constructor(type: TypeId, receiver: PassingMode | null) {
        this.type = type;
        this.receiver = receiver;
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
        this.operator = operator;
        this.declaration = declaration;
        this.name = name;
        this.receiver = receiver;
        this.signature = signature;
    }
}

export class StaticContract {
    readonly type: TypeId;
    readonly name: string;
    readonly members: List<StaticMember>;

    constructor(type: TypeId, name: owned<string>, members: owned<List<StaticMember>>) {
        this.type = type;
        this.name = name;
        this.members = move(members);
    }
}

export class AliasName implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly exported: boolean;
    constructor(type: TypeId, declaration: DeclarationId, exported: boolean) {
        this.type = type;
        this.declaration = declaration;
        this.exported = exported;
    }
}

export class LocalSpelling implements ImplicitlyCopyable {
    readonly text: string;
    readonly renamed: boolean;

    constructor(text: owned<string>, renamed: boolean) {
        this.text = text;
        this.renamed = renamed;
    }
}

export class ProgramRows {
    plainJob: InstanceId | null;
    freshJob: InstanceId | null;
    scopedJob: InstanceId | null;
    // BodyList numbers tied to the program thread by the completed verification.
    programThread: Uint32Vector;
    // The 0.2 bootstrap requires a place in the receiver for a missing row.
    private readonly absent: null;
    modules: Table<ModuleKey, Module>;
    comments: Comments;
    written: Arena<Verified>;
    writtenAt: PairIndex;
    implementations: List<Implementation>;
    operators: List<BinaryMethod>;
    /** All proved scalar winners by lexical site and open signature.
     * An unused winner contributes to effects without selecting its body. */
    overloadSites: PairIndex;
    overloads: List<List<OverloadProof>>;
    hooks: PairIndex;
    hookProofs: List<MemberProof>;
    cloneMethods: PairIndex;
    enclosing: PairIndex;
    receiverAliases: PairIndex;
    private declaredSignatures: PairIndex;
    private signatures: List<DeclaredSignature>;
    fieldOwners: PairIndex;
    // The class owns the copy even if the request originated in a closed body.
    fieldCopies: PairIndex;
    recordPatterns: PairIndex;
    fieldDeclarations: List<List<DeclaredField>>;
    private declaredFailures: PairIndex;
    proofOf: PairIndex;
    omissions: PairIndex;
    instances: Table<InstanceKey, Instance>;
    closures: Table<ClosureKey, Closure>;
    deliveries: Table<DeliveryKey, Delivery>;
    externals: Table<ExternalKey, External>;
    moduleConstants: Table<ModuleConstantKey, ModuleConstant>;
    constants: Arena<Constant>;
    private literalKeys: PairIndex;
    private literalValues: List<ConstantId | SymbolicValue>;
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
    aliasNames: Arena<AliasName>;
    pool: Pool<ProgramPool>;
    descriptions: Descriptions;
    // What the `ast` parameters of its instances stand for.
    private roots: PairIndex;
    private forms: Arena<ClassForm>;
    private formOf: PairIndex;
    private classOf: PairIndex;
    private recordOf: PairIndex;
    private interfaceOf: PairIndex;
    private cleanupOf: PairIndex;
    // Copy permission from the closed layout. 0 is none, 1 explicit only, 2 implicit.
    private copyOf: PairIndex;
    // Native requests and their checked premises, indexed by closed type and capability.
    private threadBounds: PairIndex;
    // The names of the classes, interfaces and aliases that closed types name.
    private nameOf: PairIndex;
    private importOrigins: PairIndex;
    private importAliases: PairIndex;
    private spellings: List<LocalSpelling>;
    private names: List<string>;
    private parameterNames: List<string>;
    private genericOwners: PairIndex;
    private contractPositions: PairIndex;
    private contracts: List<StaticContract>;
    private parameterPositions: PairIndex;
    private declarations: List<Origin | null>;

    constructor() {
        this.plainJob = null;
        this.freshJob = null;
        this.scopedJob = null;
        this.programThread = new Uint32Vector(0xffff_ffff);
        this.absent = null;
        this.modules = new Table<ModuleKey, Module>();
        this.comments = new Comments();
        this.written = new Arena<Verified>();
        this.writtenAt = new PairIndex();
        this.implementations = createList<Implementation>();
        this.operators = createList<BinaryMethod>();
        this.overloadSites = new PairIndex();
        this.overloads = createList<List<OverloadProof>>();
        this.hooks = new PairIndex();
        this.hookProofs = createList<MemberProof>();
        this.cloneMethods = new PairIndex();
        this.enclosing = new PairIndex();
        this.receiverAliases = new PairIndex();
        this.declaredSignatures = new PairIndex();
        this.signatures = createList<DeclaredSignature>();
        this.fieldOwners = new PairIndex();
        this.fieldCopies = new PairIndex();
        this.recordPatterns = new PairIndex();
        this.fieldDeclarations = createList<List<DeclaredField>>();
        this.declaredFailures = new PairIndex();
        this.proofOf = new PairIndex();
        this.omissions = new PairIndex();
        this.instances = new Table<InstanceKey, Instance>();
        this.closures = new Table<ClosureKey, Closure>();
        this.deliveries = new Table<DeliveryKey, Delivery>();
        this.externals = new Table<ExternalKey, External>();
        this.moduleConstants = new Table<ModuleConstantKey, ModuleConstant>();
        this.constants = new Arena<Constant>();
        this.literalKeys = new PairIndex();
        this.literalValues = createList<ConstantId | SymbolicValue>();
        this.changes = new Arena<ChangedElement>();
        this.classes = new Arena<ClassLayout>();
        this.records = new Arena<RecordLayout>();
        this.interfaces = new Arena<InterfaceLayout>();
        this.requirements = new Arena<Requirement>();
        this.cleanups = new Arena<Cleanup>();
        this.fields = new Arena<Field>();
        this.parts = new Arena<CleanupPart>();
        this.inputs = new Arena<Input>();
        this.entries = new Arena<Entry>();
        this.aliases = new Arena<ExportedAlias>();
        this.aliasNames = new Arena<AliasName>();
        this.pool = new Pool<ProgramPool>();
        this.descriptions = new Descriptions();
        this.roots = new PairIndex();
        this.forms = new Arena<ClassForm>();
        this.formOf = new PairIndex();
        this.classOf = new PairIndex();
        this.recordOf = new PairIndex();
        this.interfaceOf = new PairIndex();
        this.cleanupOf = new PairIndex();
        this.copyOf = new PairIndex();
        this.threadBounds = new PairIndex();
        this.nameOf = new PairIndex();
        this.importOrigins = new PairIndex();
        this.importAliases = new PairIndex();
        this.spellings = createList<LocalSpelling>();
        this.names = createList<string>();
        this.parameterNames = createList<string>();
        this.genericOwners = new PairIndex();
        this.contractPositions = new PairIndex();
        this.contracts = createList<StaticContract>();
        this.parameterPositions = new PairIndex();
        this.declarations = createList<Origin | null>();
    }

    addLibraryRoot(this: mut<ProgramRows>, id: ModuleId): void {
        this.roots.insert(id.position, 0, 0);
    }
    libraryRoot(id: ModuleId): boolean {
        return this.roots.lookup(id.position, 0) !== null;
    }

    indexed(): boolean {
        const forms: borrow<PairIndex> = this.formOf;
        const classes: borrow<Arena<ClassLayout>> = this.classes;
        const records: borrow<Arena<RecordLayout>> = this.records;
        const interfaces: borrow<Arena<InterfaceLayout>> = this.interfaces;
        const cleanups: borrow<Arena<Cleanup>> = this.cleanups;
        return (
            indexedRows(forms, this.forms.count(), i => forms.leftAt(i)) &&
            indexedRows(this.classOf, classes.count(), i => classes.at(new Id<ClassLayout>(i)).type.position) &&
            indexedRows(this.recordOf, records.count(), i => records.at(new Id<RecordLayout>(i)).type.position) &&
            indexedRows(
                this.interfaceOf,
                interfaces.count(),
                i => interfaces.at(new Id<InterfaceLayout>(i)).type.position,
            ) &&
            indexedRows(this.cleanupOf, cleanups.count(), i => cleanups.at(new Id<Cleanup>(i)).type.position)
        );
    }

    bindLiteral(this: mut<ProgramRows>, original: ConstantId, value: ConstantId | SymbolicValue): void {
        if (this.literalKeys.insert(original.position, 0, rowCount(this.literalValues)) !== null) {
            throw new Error("A proof literal has already been published");
        }
        appendRow<ConstantId | SymbolicValue>(this.literalValues, value);
    }

    writtenLiteral(original: ConstantId): ConstantId | SymbolicValue {
        const position = this.literalKeys.lookup(original.position, 0);
        if (position === null) {
            throw new Error("No published value for a proof literal");
        }
        return rowAt(this.literalValues, position);
    }

    recordSignature(this: mut<ProgramRows>, method: DeclarationId, type: TypeId, receiver: PassingMode | null): void {
        if (this.declaredSignatures.insert(method.position, 0, rowCount(this.signatures)) !== null) {
            throw new Error("Duplicate callable declaration");
        }
        appendRow(this.signatures, new DeclaredSignature(type, receiver));
    }

    declaredSignature(method: DeclarationId): DeclaredSignature {
        const index = this.declaredSignatures.lookup(method.position, 0);
        if (index === null) {
            throw new Error("No checked signature for this written declaration");
        }
        return rowAt(this.signatures, index);
    }

    receiverParameter(method: DeclarationId, parameter: TypeId): TypeId | null {
        const at = this.receiverAliases.lookup(method.position, parameter.position);
        return at === null ? null : new Id<TypeRow>(at);
    }

    classDeclaration(owner: DeclarationId): ClassForm | null {
        const position = this.formOf.lookup(owner.position, 0);
        return position === null ? null : this.forms.at(new Id<ClassForm>(position));
    }

    addForm(this: mut<ProgramRows>, owner: DeclarationId, form: ClassForm): void {
        if (this.formOf.lookup(owner.position, 0) !== null) {
            throw new Error("Duplicate form declaration");
        }
        this.formOf.insert(owner.position, 0, this.forms.add(form).position);
    }

    addClass(this: mut<ProgramRows>, layout: ClassLayout): void {
        if (this.classOf.lookup(layout.type.position, 0) !== null) {
            throw new Error("Duplicate class declaration");
        }
        this.classOf.insert(layout.type.position, 0, this.classes.add(layout).position);
    }

    addRecord(this: mut<ProgramRows>, layout: RecordLayout): void {
        if (this.recordOf.lookup(layout.type.position, 0) !== null) {
            throw new Error("Duplicate record declaration");
        }
        this.recordOf.insert(layout.type.position, 0, this.records.add(layout).position);
    }

    addInterface(this: mut<ProgramRows>, layout: InterfaceLayout): void {
        if (this.interfaceOf.lookup(layout.type.position, 0) !== null) {
            throw new Error("Duplicate interface declaration");
        }
        this.interfaceOf.insert(layout.type.position, 0, this.interfaces.add(layout).position);
    }

    addCleanup(this: mut<ProgramRows>, cleanup: Cleanup): void {
        if (this.cleanupOf.lookup(cleanup.type.position, 0) !== null) {
            throw new Error("Duplicate cleanup declaration");
        }
        this.cleanupOf.insert(cleanup.type.position, 0, this.cleanups.add(cleanup).position);
    }

    nativeArguments(this: mut<ProgramRows>, types: Types, owner: DeclarationId, actuals: TypeRange): void {
        for (let slot: uint32 = 0; slot < actuals.count; slot += 1) {
            const formal = types.parameterAt(owner, slot);
            if (formal === null) {
                continue;
            }
            const send = assumes(types, formal, sendable);
            const share = assumes(types, formal, shareable);
            if (!send && !share) {
                continue;
            }
            const type = types.argument(actuals, slot);
            if (types.open(type)) {
                continue;
            }
            if (send) {
                this.requestBound(type, sendable);
            }
            if (share) {
                this.requestBound(type, shareable);
            }
        }
    }

    requestBound(this: mut<ProgramRows>, type: TypeId, capability: ThreadCapability): void {
        this.threadBounds.insert(type.position, capability.send ? 1 : 0, 0);
    }

    // Each inserted pair also queues the premises of that proof. A repeated
    // pair (including a recursive field) adds no further work.
    closeThreadBounds(this: mut<ProgramRows>, types: Types): void {
        for (let row: uint32 = 0; row < this.threadBounds.count(); row += 1) {
            const type = new Id<TypeRow>(this.threadBounds.leftAt(row));
            const key = this.threadBounds.rightAt(row);
            const capability = key === 1 ? sendable : shareable;
            const parts = new ThreadParts(types, type, capability);
            const count = parts.count;
            if (count !== null) {
                for (let i: uint32 = 0; i < count; i += 1) {
                    this.requestBound(parts.part(i), parts.requires(i));
                }
            } else if (types.kind(type).same(kindNominal)) {
                const layout: borrow<ClassLayout | null> = this.classLayout(type);
                if (layout !== null && layout.form.category === null) {
                    const fields = layout.fields;
                    for (let i: uint32 = 0; i < fields.count; i += 1) {
                        const field = this.fields.at(this.pool.at(fields, i)).type;
                        this.threadBounds.insert(field.position, key, 0);
                    }
                }
            }
        }
    }

    requested(type: TypeId, capability: ThreadCapability): boolean {
        return this.threadBounds.lookup(type.position, capability.send ? 1 : 0) !== null;
    }

    addEvidence(this: mut<ProgramRows>, type: TypeId, copies: boolean, implicit: boolean): void {
        if (implicit && !copies) {
            throw new Error("Inconsistent copy permission");
        }
        const permission: uint32 = implicit ? 2 : copies ? 1 : 0;
        if (this.copyOf.insert(type.position, 0, permission) !== null) {
            throw new Error("Duplicate layout evidence");
        }
    }

    hasEvidence(type: TypeId): boolean {
        return this.copyOf.lookup(type.position, 0) !== null;
    }

    private permission(type: TypeId): uint32 {
        const answer = this.copyOf.lookup(type.position, 0);
        if (answer === null) {
            throw new Error("Missing layout evidence");
        }
        return answer;
    }

    layoutCopies(type: TypeId): boolean {
        return this.permission(type) !== 0;
    }
    implicit(type: TypeId): boolean {
        return this.permission(type) === 2;
    }

    addImport(
        this: mut<ProgramRows>,
        from: ModuleId,
        declaration: Origin | TypeId,
        text: string,
        renamed: boolean,
    ): void {
        const next = rowCount(this.spellings);
        const old = is<Origin>(declaration)
            ? this.importOrigins.insert(from.position, declaration.node.position, next)
            : this.importAliases.insert(from.position, declaration.position, next);
        if (old === null) {
            appendRow(this.spellings, new LocalSpelling(text, renamed));
        } else if (renamed && !rowAt(this.spellings, old).renamed) {
            replaceRow(this.spellings, old, new LocalSpelling(text, true));
        }
    }

    imported(from: ModuleId, declaration: Origin | TypeId): LocalSpelling | null {
        const position = is<Origin>(declaration)
            ? this.importOrigins.lookup(from.position, declaration.node.position)
            : this.importAliases.lookup(from.position, declaration.position);
        return position === null ? null : rowAt(this.spellings, position);
    }

    addGeneric(this: mut<ProgramRows>, site: Id<Node>, owner: DeclarationId): void {
        this.genericOwners.insert(site.position, 0, owner.position);
    }

    sourceOwner(id: InstanceId): DeclarationId | null {
        const instance = this.instances.at(id);
        const owner = this.genericOwners.lookup(instance.origin.node.position, 0);
        return owner === null ? null : new Id<Declaration>(owner);
    }

    recordFailure(this: mut<ProgramRows>, method: DeclarationId, failure: boolean | null): void {
        const answer: uint32 = failure === null ? 2 : failure ? 1 : 0;
        const previous = this.declaredFailures.insert(method.position, 0, answer);
        if (previous !== null && previous !== answer) {
            throw new Error("Inconsistent declaration effect");
        }
    }

    hook(owner: DeclarationId): MemberProof | null {
        const index = this.hooks.lookup(owner.position, 0);
        return index === null ? null : rowAt(this.hookProofs, index);
    }

    failure(method: DeclarationId): boolean | null {
        const answer = this.declaredFailures.lookup(method.position, 0);
        return answer === null || answer === 2 ? null : answer === 1;
    }

    addContract(this: mut<ProgramRows>, owner: DeclarationId, contract: owned<StaticContract>): void {
        if (this.contractPositions.insert(owner.position, 0, rowCount(this.contracts)) !== null) {
            throw new Error("Repeated interface declaration");
        }
        appendRow(this.contracts, move(contract));
    }

    contract(owner: DeclarationId | null): borrow<StaticContract | null, this> {
        const index = owner === null ? null : this.contractPositions.lookup(owner.position, 0);
        if (index === null) {
            return this.absent;
        }
        return rowAt(this.contracts, index);
    }

    addParameter(this: mut<ProgramRows>, type: TypeId, name: string): void {
        if (this.parameterPositions.insert(type.position, 0, rowCount(this.parameterNames)) === null) {
            appendRow(this.parameterNames, name);
        }
    }

    parameterName(type: TypeId): string | null {
        const index = this.parameterPositions.lookup(type.position, 0);
        return index === null ? null : rowAt(this.parameterNames, index);
    }

    addName(this: mut<ProgramRows>, declaration: DeclarationId, name: string, origin: Origin | null): void {
        if (this.nameOf.insert(declaration.position, 0, rowCount(this.names)) !== null) {
            return;
        }
        appendRow(this.names, name);
        appendRow<Origin | null>(this.declarations, origin);
    }

    // Null for a declaration used only to compare forms.
    declarationOrigin(declaration: DeclarationId): Origin | null {
        const position = this.nameOf.lookup(declaration.position, 0);
        if (position === null) {
            throw new Error("A type without a declaration");
        }
        return rowAt(this.declarations, position);
    }

    nameOfDeclaration(declaration: DeclarationId): borrow<string, this> {
        const position = this.nameOf.lookup(declaration.position, 0);
        if (position === null) {
            throw new Error("A type without a name");
        }
        return rowAt(this.names, position);
    }

    classLayout(type: TypeId): borrow<ClassLayout | null, this> {
        const position = this.classOf.lookup(type.position, 0);
        if (position === null) {
            return this.absent;
        }
        return this.classes.at(new Id<ClassLayout>(position));
    }

    className(type: TypeId): borrow<string, this> {
        const layout: borrow<ClassLayout | null> = this.classLayout(type);
        if (layout === null) {
            throw new Error("Expected a class");
        }
        return layout.name;
    }

    // The class is `@reference`, so its values are objects with several names.
    shared(type: TypeId): boolean {
        const layout: borrow<ClassLayout | null> = this.classLayout(type);
        return layout !== null && layout.form.reference;
    }

    recordLayout(type: TypeId): borrow<RecordLayout | null, this> {
        const position = this.recordOf.lookup(type.position, 0);
        if (position === null) {
            return this.absent;
        }
        return this.records.at(new Id<RecordLayout>(position));
    }

    // The fields of a class or a record. Null for other types.
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null {
        const layout: borrow<ClassLayout | null> = this.classLayout(type);
        if (layout !== null) {
            return layout.fields;
        }
        const record: borrow<RecordLayout | null> = this.recordLayout(type);
        return record === null ? null : record.fields;
    }

    interfaceLayout(type: TypeId): borrow<InterfaceLayout | null, this> {
        const position = this.interfaceOf.lookup(type.position, 0);
        if (position === null) {
            return this.absent;
        }
        return this.interfaces.at(new Id<InterfaceLayout>(position));
    }

    requirementAt(type: TypeId, position: uint32): Id<Requirement> {
        const layout: borrow<InterfaceLayout | null> = this.interfaceLayout(type);
        if (layout === null) {
            throw new Error("Missing interface layout");
        }
        return this.pool.at(layout.requirements, position);
    }

    // The work plan for evaluation and assembly. The complete end kind is Program.cleanup.
    cleanup(type: TypeId): borrow<Cleanup | null, this> {
        const position = this.cleanupOf.lookup(type.position, 0);
        if (position === null) {
            return this.absent;
        }
        return this.cleanups.at(new Id<Cleanup>(position));
    }
}

// Only the allocation source advances when the caller makes a selection.
export class Assembly {
    readonly program: Program;
    stamps: BodyStamps;

    constructor(program: owned<Program>, stamps: owned<BodyStamps>) {
        this.program = move(program);
        this.stamps = move(stamps);
    }
}

// Everything that a backend reads. Nothing changes after it was made.
export class Program {
    kernels: Kernels;
    attributes: Attributes;
    placements: PackedStorage;
    readonly types: Types;
    readonly rows: ProgramRows;
    private readonly sites: Table<Node, Site>;
    // By module.
    private readonly lines: List<Lines>;
    // The function that runs, or null for a library.
    readonly main: InstanceId | null;
    readonly driverRoots: Driver;

    constructor(
        types: owned<Types>,
        rows: owned<ProgramRows>,
        sites: owned<Table<Node, Site>>,
        lines: owned<List<Lines>>,
        entry: EntryPoints,
    ) {
        this.kernels = new Kernels();
        this.attributes = new Attributes();
        this.placements = new PackedStorage();
        this.types = move(types);
        this.rows = move(rows);
        this.sites = move(sites);
        this.lines = move(lines);
        this.main = entry.main;
        this.driverRoots = entry.driver;
    }

    packed(type: TypeId): borrow<PackedPlacement | null, this> {
        return this.placements.packed(type);
    }
    addressCount(body: uint32): uint32 {
        return this.placements.addressCount(body);
    }
    address(body: uint32, index: uint32): AddressDemand {
        return this.placements.address(body, index);
    }

    at<T>(run: Run<T, ProgramPool>, position: uint32): Id<T> {
        return this.rows.pool.at(run, position);
    }
    entry(position: uint32): Entry {
        return this.rows.entries.at(new Id<Entry>(position));
    }
    alias(position: uint32): ExportedAlias {
        return this.rows.aliases.at(new Id<ExportedAlias>(position));
    }
    instance(id: Id<InstanceKey>): borrow<Instance, this> {
        return this.rows.instances.at(id);
    }
    closure(id: Id<ClosureKey>): borrow<Closure, this> {
        return this.rows.closures.at(id);
    }
    external(id: Id<ExternalKey>): borrow<External, this> {
        return this.rows.externals.at(id);
    }
    delivery(id: Id<DeliveryKey>): Delivery {
        return this.rows.deliveries.at(id);
    }
    libraryRoot(id: ModuleId): boolean {
        return this.rows.libraryRoot(id);
    }
    driverModule(id: ModuleId): boolean {
        const plain = this.rows.plainJob;
        return plain !== null && this.instance(plain).module.same(id);
    }
    module(id: Id<ModuleKey>): Module {
        return this.rows.modules.at(id);
    }
    constant(id: Id<ModuleConstantKey>): ModuleConstant {
        return this.rows.moduleConstants.at(id);
    }
    value(id: Id<Constant>): Constant {
        return this.rows.constants.at(id);
    }
    component(id: Id<ChangedElement>): ChangedElement {
        return this.rows.changes.at(id);
    }
    input(id: Id<Input>): Input {
        return this.rows.inputs.at(id);
    }
    field(id: Id<Field>): Field {
        return this.rows.fields.at(id);
    }
    requirement(id: Id<Requirement>): Requirement {
        return this.rows.requirements.at(id);
    }
    part(id: Id<CleanupPart>): CleanupPart {
        return this.rows.parts.at(id);
    }
    entries(): uint32 {
        return this.rows.entries.count();
    }
    aliases(): uint32 {
        return this.rows.aliases.count();
    }
    modules(): uint32 {
        return this.rows.modules.count();
    }
    instances(): uint32 {
        return this.rows.instances.count();
    }
    closures(): uint32 {
        return this.rows.closures.count();
    }
    constants(): uint32 {
        return this.rows.moduleConstants.count();
    }
    values(): uint32 {
        return this.rows.constants.count();
    }
    deliveries(): uint32 {
        return this.rows.deliveries.count();
    }
    externals(): uint32 {
        return this.rows.externals.count();
    }

    classForm(type: TypeId): ClassForm | null {
        if (!this.types.kind(type).same(kindNominal)) {
            return null;
        }
        return this.rows.classDeclaration(this.types.nominalOwner(type));
    }

    classLayout(type: TypeId): borrow<ClassLayout | null, this> {
        return this.rows.classLayout(type);
    }
    recordLayout(type: TypeId): borrow<RecordLayout | null, this> {
        return this.rows.recordLayout(type);
    }
    interfaceLayout(type: TypeId): borrow<InterfaceLayout | null, this> {
        return this.rows.interfaceLayout(type);
    }
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null {
        return this.rows.fieldsOf(type);
    }
    requirementAt(type: TypeId, position: uint32): Id<Requirement> {
        return this.rows.requirementAt(type, position);
    }
    importName(from: ModuleId, declaration: Origin | TypeId): LocalSpelling | null {
        const direct = this.rows.imported(from, declaration);
        if (direct !== null || is<Origin>(declaration)) {
            return direct;
        }
        const shape = this.types.at(declaration).shape;
        const owner = is<ClassType>(shape) ? shape.declaration : is<InterfaceType>(shape) ? shape.declaration : null;
        const origin = owner === null ? null : this.rows.declarationOrigin(owner);
        return origin === null ? null : this.rows.imported(from, origin);
    }

    // The declaration whose own parameters this function has. Null without any.
    generic(id: InstanceId): DeclarationId | null {
        return this.instance(id).application.actuals.count === 0 ? null : this.sourceOwner(id);
    }
    sourceOwner(id: InstanceId): DeclarationId | null {
        return this.rows.sourceOwner(id);
    }
    contract(owner: DeclarationId | null): borrow<StaticContract | null, this> {
        return this.rows.contract(owner);
    }
    hasEvidence(type: TypeId): boolean {
        return this.rows.hasEvidence(type);
    }
    cloneMethod(owner: DeclarationId): DeclarationId | null {
        const method = this.rows.cloneMethods.lookup(owner.position, 0);
        return method === null ? null : new Id<Declaration>(method);
    }
    // The name of a type parameter in the source. Null for any other type.
    parameterName(type: TypeId): string | null {
        return this.rows.parameterName(type);
    }
    name(id: DeclarationId): borrow<string, this> {
        return this.rows.nameOfDeclaration(id);
    }

    threadBound(type: TypeId): boolean {
        return (
            this.types.kind(type).same(kindNominal) && this.types.bounds.threadBoundClass(this.types.nominalOwner(type))
        );
    }

    callableOnce(type: TypeId): boolean {
        return this.types.callableOnce(type);
    }

    threadQualified(type: TypeId, capability: ThreadCapability): boolean {
        return this.types.threadQualified(type, capability);
    }

    threadPromise(type: TypeId, capability: ThreadCapability): borrow<ThreadPromise | null, this> {
        const owner = this.types.kind(type).same(kindNominal) ? this.types.nominalOwner(type) : null;
        return this.types.bounds.promise(owner, capability);
    }

    sendable(type: TypeId): boolean {
        return this.rows.requested(type, sendable);
    }
    shareable(type: TypeId): boolean {
        return this.rows.requested(type, shareable);
    }

    // Only an implicit copy can duplicate the representation without calling a body.
    implicit(type: TypeId): boolean {
        if (!this.types.open(type) && laidOut(this.types.kind(type))) {
            return this.rows.implicit(type);
        }
        return offersCopy(this.types, type, implicitCopy);
    }

    // Whether an explicit copy is guaranteed for this type.
    copies(type: TypeId): boolean {
        if (!this.types.open(type) && laidOut(this.types.kind(type))) {
            return this.rows.layoutCopies(type);
        }
        return offersCopy(this.types, type, explicitCopy);
    }

    // The work plan, if present, is authoritative. A plain owner only returns storage.
    cleanup(type: TypeId): EndKind {
        if (!laidOut(this.types.kind(type))) {
            return new NoEnd();
        }
        const implicit = this.rows.implicit(type);
        const plan: borrow<Cleanup | null> = this.rows.cleanup(type);
        if (plan !== null) {
            return plan;
        }
        return implicit ? new NoEnd() : new Storage();
    }

    validOrigin(origin: Origin): boolean {
        if (origin.node.position >= this.sites.count()) {
            return false;
        }
        const site = this.sites.at(origin.node);
        if (site.module.position >= this.modules() || site.start > site.end) {
            return false;
        }
        const source = origin.patternSource;
        if (source === null) {
            return true;
        }
        if (source.position >= this.sites.count()) {
            return false;
        }
        const pattern = this.sites.at(source);
        return pattern.module.same(site.module) && pattern.start <= pattern.end;
    }

    comments(site: SourceSite): borrow<CommentGroup, this> {
        return this.rows.comments.at(site.instance, site.source, site.start, site.end);
    }

    site(origin: Origin): Site {
        const site = this.sites.at(origin.node);
        return new Site(site.module, origin.start(site.start, site.end), site.end);
    }

    // The line and the column of an offset that a site has, both from 0. Offsets and columns count units of UTF-16.
    position(module: ModuleId, offset: uint32): Position {
        return rowAt(this.lines, module.position).at(offset);
    }
}

// Half-open range in the originating module. Two packages can have modules with the same name.
export class SourceSite implements ImplicitlyCopyable {
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly end: uint32;

    constructor(instance: owned<string>, source: owned<string>, start: uint32, end: uint32) {
        this.instance = instance;
        this.source = source;
        this.start = start;
        this.end = end;
    }
}

// Why a target cannot emit a program that the frontend accepted. The site is null if the options are the cause.
export class Refusal implements ImplicitlyCopyable {
    readonly code: string;
    readonly message: string;
    readonly site: SourceSite | null;
    related: SourceSite | null;

    constructor(code: owned<string>, message: owned<string>, site: SourceSite | null) {
        this.code = code;
        this.message = message;
        this.site = site;
        this.related = null;
    }
}

export function siteOf(program: Program, origin: Origin): SourceSite {
    const site = program.site(origin);
    const module = program.rows.modules.at(site.module);
    return new SourceSite(module.packageInstance, module.name, site.start, site.end);
}

// Publication also validates rows supplied independently of the add operations.
function indexedRows(index: PairIndex, count: uint32, key: (position: uint32) => uint32): boolean {
    if (index.count() !== count) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const found = index.lookup(key(i), 0);
        if (found === null || found !== i) {
            return false;
        }
    }
    return true;
}
