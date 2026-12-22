import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { ThreadCapability, TransferCapability, ArgumentAccess, OriginShape, ResultAccess, StandardModule,
    CoreKind, RootKind, FunctionKind } from "../platform/vocabulary.js";
export type { ThreadCapability, TransferCapability, ArgumentAccess, OriginShape, ResultAccess } from "../platform/vocabulary.js";
import { numericName, type NumericKind, type TypeKind, typeName } from "../model/type-names.js";
import { formField, formStaticMethod } from "../syntax/forms.js";
import { issueCredential } from "../platform/identity.js";
import { isLeft, leftValue, rightValue } from "../platform/choice.js";
import type { ResultMode } from "../types/origins.js";
import { ExternalContract } from "../model/external.js";
import type { NumericBits } from "../platform/bits.js";
import type { NamedLink } from "../binding/links.js";
import type { Bindings } from "../binding/scopes.js";
import type { Bodies, CheckedBody } from "../check/contexts.js";
import type { Headers } from "../signatures/headers.js";
import { collectionsModule, coreModule, definingModule, resourcesModule, sendable, shareable, type CoreDeclaration,
    type StandardModule as Library, type TransferCapability as Transfer } from "../model/core.js";
import type { DeclarationId, EntryId, TypeId } from "../model/ids.js";
import { Error, invalidRange, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { PassingMode, Types } from "../types/formation.js";
import type { ProgramData } from "./data.js";
import type { CoreRef, ContextRef, DeclarationRef, EntryRef, ModuleRef, NodeRef, ScopeRef, TypeRef } from "./references.js";

function transferName(value: Transfer): TransferCapability {
    return value.implicit() ? "ImplicitlyCopyable" : value.moveOnly() ? "Movable" : "Copyable";
}

export function argumentAccess(mode: PassingMode): ArgumentAccess {
    if (mode.read()) return "ReadArgument";
    if (mode.mutable()) return "MutArgument";
    if (mode.owned()) return "OwnedArgument";
    throw new Error("Unknown argument access");
}

export function resultAccess(mode: ResultMode): ResultAccess {
    if (mode.value()) return "Value";
    if (mode.read()) return "Read";
    if (mode.mutable()) return "Mut";
    throw new Error("Unknown result mode");
}

class CheckedRootFields {
    readonly data: borrow<ProgramData>;

    constructor(data: ProgramData) {
        this.data = data;
    }
}

export class CheckedRoot {
    private readonly slot: PrivateRecord<CheckedRootFields>;

    constructor(data: ProgramData) {
        this.slot = storeRecord("CheckedRoot", new CheckedRootFields(data));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    kind(): RootKind {
        return isLeft(readRecord(this, this.slot, "CheckedRoot").data.selected) ? "Application" : "Library";
    }

    module(): ModuleRef {
        const view = readRecord(this, this.slot, "CheckedRoot");
        return issueCredential(view.data.refs.module, leftValue(view.data.selected).module);
    }

    entry(): EntryRef {
        const view = readRecord(this, this.slot, "CheckedRoot");
        return issueCredential(view.data.refs.entry, leftValue(view.data.selected).entry.index());
    }
    libraryCount(): uint32 { return rightValue(readRecord(this, this.slot, "CheckedRoot").data.selected).count(); }

    libraryModule(position: owned<uint32>): ModuleRef {
        const view = readRecord(this, this.slot, "CheckedRoot");
        return issueCredential(view.data.refs.module, rightValue(view.data.selected).at(position));
    }
}

function standardName(library: Library): StandardModule {
    if (library.same(coreModule)) return "Core";
    if (library.same(collectionsModule)) return "Collections";
    if (library.same(resourcesModule)) return "Resources";
    throw new Error("Unknown standard module");
}

export class CheckedCore {
    private readonly slot: PrivateRecord<CoreDeclaration>;

    constructor(definition: CoreDeclaration) {
        this.slot = storeRecord("CheckedCore", definition);
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    name(): string { return readRecord(this, this.slot, "CheckedCore").name; }
    module(): StandardModule { return standardName(definingModule(readRecord(this, this.slot, "CheckedCore"))); }
    kind(): CoreKind {
        const view = readRecord(this, this.slot, "CheckedCore");
        if (view.isScalar()) return "Scalar";
        if (view.isResource()) return "Resource";
        if (view.isCollection()) return "Collection";
        if (view.isCapability()) return "Capability";
        if (view.isComptimeOperation()) return "ComptimeOperation";
        if (view.isOverflowScope()) return "OverflowScope";
        if (view.isMutableAccess()) return "MutableAccess";
        if (view.isOriginContract()) return "OriginContract";
        if (view.isBorrowAccess()) return "BorrowAccess";
        if (view.isOwnedAccess()) return "OwnedAccess";
        if (view.isOperatorTable()) return "OperatorTable";
        if (view.isConstructorBound()) return "ConstructorBound";
        if (view.isPatternOperation()) return "PatternOperation";
        if (view.isUnsafeOperation()) return "UnsafeOperation";
        if (view.isMoveOperation()) return "MoveOperation";
        if (view.isCopyOperation()) return "CopyOperation";
        if (view.isReferenceDecorator()) return "ReferenceDecorator";
        if (view.isDropDecorator()) return "DropDecorator";
        if (view.isFinishDecorator()) return "FinishDecorator";
        throw new Error("Unknown core role");
    }
    domain(): NumericKind { return numericName(readRecord(this, this.slot, "CheckedCore").domain()); }
}

class CheckedLinkFields {
    readonly data: borrow<ProgramData>;
    readonly binding: NamedLink;

    constructor(data: ProgramData, binding: owned<NamedLink>) {
        this.data = data;
        this.binding = binding;
    }
}

export class CheckedLink {
    private readonly slot: PrivateRecord<CheckedLinkFields>;

    constructor(data: ProgramData, binding: owned<NamedLink>) {
        this.slot = storeRecord("CheckedLink", new CheckedLinkFields(data, binding));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    standardModule(): StandardModule | null {
        const library = readRecord(this, this.slot, "CheckedLink").binding.module.library;
        return library === null ? null : standardName(library);
    }

    source(): ModuleRef {
        const view = readRecord(this, this.slot, "CheckedLink");
        const file = view.binding.module.file;
        if (file === null) throw new Error("Not a source module");
        return issueCredential(view.data.refs.module, file);
    }

    typeCore(): CoreRef | null {
        const view = readRecord(this, this.slot, "CheckedLink");
        const binding = view.data.bindings.linkCore(view.binding);
        return binding !== null ? issueCredential(view.data.refs.core, binding.id.position) : null;
    }

    valueCore(): CoreRef | null {
        const view = readRecord(this, this.slot, "CheckedLink");
        const binding = view.binding.value;
        const position = binding === null ? null : binding.corePosition();
        return position === null ? null : issueCredential(view.data.refs.core, position);
    }

    typeDeclaration(): DeclarationRef | null {
        const view = readRecord(this, this.slot, "CheckedLink");
        const target = view.data.bindings.linkSource(view.binding);
        return target === null ? null : issueCredential(view.data.refs.declaration, target.owner.index());
    }

    valueCount(): uint32 {
        const binding = readRecord(this, this.slot, "CheckedLink").binding.value;
        if (binding === null) return 0;
        if (binding.family !== null) return binding.family.count();
        return binding.firstSource() === null ? 0 : 1;
    }

    valueAt(position: owned<uint32>): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedLink");
        const binding = view.binding.value;
        if (binding === null) invalidRange("Missing source value");
        if (binding.family !== null) {
            return issueCredential(view.data.refs.declaration, view.data.bindings.overload(binding.family, position).index());
        }
        const first = binding.firstSource();
        if (first === null || position !== 0) invalidRange("Not a source declaration");
        return issueCredential(view.data.refs.declaration, first.index());
    }
}

class CheckedDeclarationFields {
    readonly data: borrow<ProgramData>;
    readonly id: DeclarationId;

    constructor(data: ProgramData, id: owned<DeclarationId>) {
        this.data = data;
        this.id = id;
    }
}

export class CheckedDeclaration {
    private readonly slot: PrivateRecord<CheckedDeclarationFields>;

    constructor(data: ProgramData, id: owned<DeclarationId>) {
        this.slot = storeRecord("CheckedDeclaration", new CheckedDeclarationFields(data, id));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    module(): ModuleRef {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const definition = view.data.bindings.definition(view.id);
        return issueCredential(view.data.refs.module, view.data.bindings.syntax().fileOf(definition).position);
    }
    definition(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return issueCredential(view.data.refs.node, view.data.bindings.definition(view.id).index());
    }
    functionKind(): FunctionKind {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const modifier = view.data.bindings.syntax().functionModifier(view.data.bindings.definition(view.id));
        return modifier === null ? "Ordinary" : modifier.generator ? "Generator" : "Async";
    }
    external(): ExternalContract | null {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const definition = view.data.bindings.definition(view.id);
        const position = view.data.headers.external.lookup(definition);
        if (position === null) return null;
        return new ExternalContract(view.data.bindings.syntax().external(position));
    }
    declaredType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return issueCredential(view.data.refs.type, view.data.headers.declaredType(view.data.bindings.syntax(), view.id).index());
    }
    fieldAccess(): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const bindings: borrow<Bindings> = view.data.bindings;
        const syntax = bindings.syntax();
        const field = bindings.definition(view.id);
        if (!syntax.kind(field).same(formField)) throw new Error("Not a field declaration");
        return resultAccess(view.data.headers.loanAccess(bindings, syntax.fieldType(field)));
    }
    typeParameterCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return view.data.bindings.syntax().typeParameterCount(view.data.bindings.definition(view.id));
    }

    typeParameter(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const list = view.data.bindings.syntax().typeParameters(view.data.bindings.definition(view.id));
        if (list === null) invalidRange("No type parameters");
        return issueCredential(view.data.refs.node, view.data.bindings.syntax().child(list, position).index());
    }

    containingDeclaration(): DeclarationRef | null {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const parent = view.data.bindings.parent(view.id);
        return parent === null ? null : issueCredential(view.data.refs.declaration, parent.index());
    }

    isPrivate(): boolean {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return view.data.bindings.syntax().restricted(view.data.bindings.definition(view.id));
    }

    isReadonlyField(): boolean {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return view.data.bindings.syntax().readonlyField(view.data.bindings.definition(view.id));
    }

    decorator(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const site = view.data.bindings.syntax().decorator(view.data.bindings.definition(view.id));
        return site === null ? null : issueCredential(view.data.refs.node, site.index());
    }

    nameNode(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return issueCredential(view.data.refs.node, view.data.bindings.nameNode(view.id).index());
    }
    name(): string {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return view.data.bindings.syntax().spelling(view.data.bindings.nameNode(view.id));
    }
    exported(): boolean {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return view.data.bindings.exported(view.id);
    }
    resultType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return issueCredential(view.data.refs.type, view.data.headers.resultType(view.data.bindings.syntax(), view.id).index());
    }
}

function staticBits(types: Types, id: TypeId): NumericBits {
    const value = types.staticValue(id);
    if (!value.kind.numeric()) throw new Error("Not a static integer");
    return value.bits;
}

class CheckedTypeFields {
    readonly data: borrow<ProgramData>;
    readonly id: TypeId;

    constructor(data: ProgramData, id: owned<TypeId>) {
        this.data = data;
        this.id = id;
    }
}

export class CheckedType {
    private readonly slot: PrivateRecord<CheckedTypeFields>;

    constructor(data: ProgramData, id: owned<TypeId>) {
        this.slot = storeRecord("CheckedType", new CheckedTypeFields(data, id));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    kind(): TypeKind {
        const view = readRecord(this, this.slot, "CheckedType");
        return typeName(view.data.headers.types().kind(view.id));
    }

    fieldCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.bindings.fieldCount(view.data.headers.types().nominalOwner(view.id));
    }

    fieldAt(position: owned<uint32>): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const owner = view.data.headers.types().nominalOwner(view.id);
        return issueCredential(view.data.refs.declaration, view.data.bindings.fieldAt(owner, position).index());
    }

    fieldType(position: owned<uint32>): TypeRef | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const headers: borrow<Headers> = view.data.headers;
        const owner = headers.types().nominalOwner(view.id);
        const field = view.data.bindings.fieldAt(owner, position);
        const type = headers.component(view.data.bindings, view.id, field);
        return type === null ? null : issueCredential(view.data.refs.type, type.index());
    }

    requiresFinish(): boolean {
        const view = readRecord(this, this.slot, "CheckedType");
        const headers: borrow<Headers> = view.data.headers;
        return headers.requiresFinish(headers.types().nominalOwner(view.id));
    }

    dropHook(): DeclarationRef | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const headers: borrow<Headers> = view.data.headers;
        const hook = headers.dropHook(headers.types().nominalOwner(view.id));
        return hook === null ? null : issueCredential(view.data.refs.declaration, hook.index());
    }

    dropEntry(): EntryRef | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const types = view.data.headers.types();
        const hook = view.data.headers.dropHook(types.nominalOwner(view.id));
        if (hook === null || types.open(view.id)) return null;
        const bodies: borrow<Bodies> = view.data.bodies;
        let entry = bodies.entryFor(hook);
        if (view.data.bindings.syntax().isTemplate(hook.index())) {
            const key = types.sequence(null, view.id);
            entry = key === null ? null : bodies.instanceEntry(hook, key);
        }
        return entry === null ? null : issueCredential(view.data.refs.entry, entry.index());
    }

    nominalCapability(): TransferCapability {
        const view = readRecord(this, this.slot, "CheckedType");
        return transferName(view.data.headers.types().nominalCapability(view.id));
    }

    requiresThreadCapability(requirement: ThreadCapability): boolean {
        const view = readRecord(this, this.slot, "CheckedType");
        const types = view.data.headers.types();
        const variable = types.variable(view.id);
        return types.threadBound(variable.declaration, variable.position, requirement === "Sendable" ? sendable : shareable);
    }

    variableCapability(): TransferCapability | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const types = view.data.headers.types();
        const variable = types.variable(view.id);
        const capability = types.transferBound(variable.declaration, variable.position);
        return capability === null ? null : transferName(capability);
    }

    staticDomain(): TypeRef | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const domain = view.data.headers.types().staticDomain(view.id);
        return domain === null ? null : issueCredential(view.data.refs.type, domain.index());
    }

    staticBoolean(): boolean {
        const view = readRecord(this, this.slot, "CheckedType");
        const value = view.data.headers.types().staticValue(view.id).booleanValue();
        if (value === null) throw new Error("Not a static boolean");
        return value;
    }

    staticLow(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return staticBits(view.data.headers.types(), view.id).low;
    }
    staticHigh(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return staticBits(view.data.headers.types(), view.id).high;
    }

    constructorArity(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().constructorArity(view.id);
    }

    constructorDeclaration(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const owner = view.data.headers.types().constructorInfo(view.id).declaration;
        return issueCredential(view.data.refs.declaration, owner.index());
    }

    applicationHead(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const head = view.data.headers.types().applicationHead(view.id);
        return issueCredential(view.data.refs.type, head.index());
    }

    selfOwner(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const owner = view.data.headers.types().selfOwner(view.id);
        return issueCredential(view.data.refs.declaration, owner.index());
    }

    nominalDeclaration(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const owner = view.data.headers.types().nominalOwner(view.id);
        return issueCredential(view.data.refs.declaration, owner.index());
    }

    typeArgumentCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().argumentCount(view.id);
    }

    typeArgument(position: owned<uint32>): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const type = view.data.headers.types().argument(view.id, position);
        return issueCredential(view.data.refs.type, type.index());
    }

    variableOwner(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const variable = view.data.headers.types().variable(view.id);
        return issueCredential(view.data.refs.declaration, variable.declaration.index());
    }

    variablePosition(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().variable(view.id).position;
    }

    parameterCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().parameterCount(view.id);
    }

    parameterAccess(position: uint32): ArgumentAccess {
        const view = readRecord(this, this.slot, "CheckedType");
        return argumentAccess(view.data.headers.types().parameterAccess(view.id, position));
    }

    parameterType(position: owned<uint32>): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const parameter = view.data.headers.types().parameterType(view.id, position);
        return issueCredential(view.data.refs.type, parameter.index());
    }

    alternativeCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().alternativeCount(view.id);
    }

    alternative(position: owned<uint32>): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const type = view.data.headers.types().alternative(view.id, position);
        return issueCredential(view.data.refs.type, type.index());
    }

    resultAccess(): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedType");
        return resultAccess(view.data.headers.types().resultBinding(view.id).access);
    }

    originCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).count();
    }

    originAccess(position: uint32): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedType");
        return resultAccess(view.data.headers.types().resultBinding(view.id).at(position).access);
    }

    originShape(position: uint32): OriginShape {
        const view = readRecord(this, this.slot, "CheckedType");
        const extent = view.data.headers.types().resultBinding(view.id).at(position).shape;
        if (extent.leaf()) return "Leaf";
        if (extent.common()) return "Common";
        if (extent.subtree()) return "Subtree";
        throw new Error("Unknown origin extent");
    }

    originInputDepth(position: uint32): uint32 | null {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).at(position).inputDepth;
    }

    originCarried(position: uint32): boolean {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).at(position).carried;
    }

    originParameter(position: uint32): uint32 | null {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).at(position).parameter;
    }

    originFieldCount(position: uint32): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).at(position).fieldCount();
    }

    originField(position: owned<uint32>, depth: owned<uint32>): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const binding = view.data.headers.types().resultBinding(view.id);
        return issueCredential(view.data.refs.declaration, binding.field(position, depth).index());
    }

    resultType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const result = view.data.headers.types().resultType(view.id);
        return issueCredential(view.data.refs.type, result.index());
    }
}

class CheckedEntryFields {
    readonly data: borrow<ProgramData>;
    readonly id: EntryId;
    readonly record: CheckedBody;

    constructor(data: ProgramData, id: owned<EntryId>) {
        this.data = data;
        this.id = id;
        this.record = data.bodies.entry(id);
    }
}

export class CheckedEntry {
    private readonly slot: PrivateRecord<CheckedEntryFields>;

    constructor(data: ProgramData, id: owned<EntryId>) {
        this.slot = storeRecord("CheckedEntry", new CheckedEntryFields(data, id));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    name(): string {
        const view = readRecord(this, this.slot, "CheckedEntry");
        const name = view.data.bindings.nameNode(view.record.declaration());
        return view.data.bindings.syntax().spelling(name);
    }

    declaration(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.declaration, view.record.declaration().index());
    }
    functionNode(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.node, view.record.functionNode().index());
    }
    body(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.node, view.record.body().index());
    }
    scope(): ScopeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.scope, view.data.bindings.blockScope(view.record.declaration()).index());
    }
    context(): ContextRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.context, view.data.bodies.contextOf(view.id).index());
    }
    callableType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.type, view.record.callableType().index());
    }
    resultType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.type, view.record.resultType().index());
    }

    typeArgumentCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedEntry");
        const context = view.data.bodies.context(view.data.bodies.contextOf(view.id));
        const key = context.specialization;
        return key === null ? 0 : view.data.bodies.instance(key).argumentCount();
    }

    typeArgument(position: owned<uint32>): TypeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        const context = view.data.bodies.context(view.data.bodies.contextOf(view.id));
        const key = context.specialization;
        if (key === null) invalidRange("No entry arguments");
        return issueCredential(view.data.refs.type, view.data.bodies.instance(key).argument(view.data.headers.types(), position).index());
    }

    containingType(): TypeRef | null {
        const view = readRecord(this, this.slot, "CheckedEntry");
        const declaration = view.record.declaration();
        const parent = view.data.bindings.parent(declaration);
        if (parent === null || view.data.bindings.syntax().kind(view.record.functionNode()).same(formStaticMethod)) return null;
        const context = view.data.bodies.context(view.data.bodies.contextOf(view.id));
        const key = context.specialization;
        const receiver = key === null ? view.data.headers.declaredType(view.data.bindings.syntax(), parent) : view.data.bodies.instance(key).receiver;
        if (receiver === null) throw new Error("Missing instance receiver");
        return issueCredential(view.data.refs.type, receiver.index());
    }
}
