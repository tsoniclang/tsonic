import { type Family, firstSource, typeSource, type NamedLink } from "../names/symbol.js";
import { type CoreDeclaration, definingModule } from "../names/core.js";
import { scalarDomain } from "../types/domains.js";
import { legacyDecorator, legacyFieldType, legacyFunctionModifier, legacyKind, legacyReadonlyField,
    legacyRestricted, legacySpelling, legacyTypeParameterCount, legacyTypeParameters, formField,
    formStaticMethod } from "../syntax/legacy.js";
import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { ResultAccess, StandardModule,
    CoreKind, RootKind, FunctionKind } from "../platform/vocabulary.js";
import { numericName, type NumericKind } from "../types/type-names.js";
import { issueCredential } from "../platform/identity.js";
import { isLeft, leftValue, rightValue } from "../platform/choice.js";
import { ExternalContract } from "../source/external.js";
import type { Bindings } from "../names/scopes.js";
import type { CheckedBody } from "../check/body-data.js";
import { collectionsModule, coreModule, resourcesModule, type StandardModule as Library } from "../names/standard.js";
import { type DeclarationId } from "../names/declaration.js";
import { type EntryId } from "../base/ids.js";
import { is, Error, invalidRange, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { ProgramData } from "./data.js";
import type { CoreRef, ContextRef, DeclarationRef, EntryRef, ModuleRef, NodeRef, ScopeRef, TypeRef } from "./references.js";
import { resultAccess } from "./type-observations.js";

export type { ThreadCapability, TransferCapability, ArgumentAccess, OriginShape, ResultAccess } from "../platform/vocabulary.js";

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
        return issueCredential(view.data.refs.entry, leftValue(view.data.selected).entry.position);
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
    domain(): NumericKind { return numericName(scalarDomain(readRecord(this, this.slot, "CheckedCore"))); }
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
        const library = readRecord(this, this.slot, "CheckedLink").binding.module;
        return is<Library>(library) ? standardName(library) : null;
    }

    source(): ModuleRef {
        const view = readRecord(this, this.slot, "CheckedLink");
        const file = view.binding.module;
        if (is<Library>(file)) throw new Error("Not a source module");
        return issueCredential(view.data.refs.module, file.position);
    }

    typeCore(): CoreRef | null {
        const view = readRecord(this, this.slot, "CheckedLink");
        const binding = view.data.bindings.linkCore(view.binding);
        return binding !== null ? issueCredential(view.data.refs.core, binding.id.position) : null;
    }

    valueCore(): CoreRef | null {
        const view = readRecord(this, this.slot, "CheckedLink");
        const binding = view.binding.value;
        const position = is<CoreDeclaration>(binding) ? binding.id.position : null;
        return position === null ? null : issueCredential(view.data.refs.core, position);
    }

    typeDeclaration(): DeclarationRef | null {
        const view = readRecord(this, this.slot, "CheckedLink");
        const target = view.data.bindings.linkSource(view.binding);
        return target === null ? null : issueCredential(view.data.refs.declaration, typeSource(target).owner.position);
    }

    valueCount(): uint32 {
        const binding = readRecord(this, this.slot, "CheckedLink").binding.value;
        if (binding === null) return 0;
        if (is<Family>(binding)) return binding.count();
        return firstSource(binding) === null ? 0 : 1;
    }

    valueAt(position: owned<uint32>): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedLink");
        const binding = view.binding.value;
        if (binding === null) invalidRange("Missing source value");
        if (is<Family>(binding)) {
            return issueCredential(view.data.refs.declaration, view.data.bindings.overload(binding, position).position);
        }
        const first = firstSource(binding);
        if (first === null || position !== 0) invalidRange("Not a source declaration");
        return issueCredential(view.data.refs.declaration, first.position);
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
        return issueCredential(view.data.refs.node, view.data.bindings.definition(view.id).position);
    }
    functionKind(): FunctionKind {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const modifier = legacyFunctionModifier(view.data.bindings.syntax(), view.data.bindings.definition(view.id));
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
        return issueCredential(view.data.refs.type, view.data.headers.declaredType(view.data.bindings.syntax(), view.id).position);
    }
    fieldAccess(): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const bindings: borrow<Bindings> = view.data.bindings;
        const syntax = bindings.syntax();
        const field = bindings.definition(view.id);
        if (!legacyKind(syntax, field).same(formField)) throw new Error("Not a field declaration");
        return resultAccess(view.data.headers.loanAccess(bindings, legacyFieldType(syntax, field)));
    }
    typeParameterCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return legacyTypeParameterCount(view.data.bindings.syntax(), view.data.bindings.definition(view.id));
    }

    typeParameter(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const list = legacyTypeParameters(view.data.bindings.syntax(), view.data.bindings.definition(view.id));
        if (list === null) invalidRange("No type parameters");
        return issueCredential(view.data.refs.node, view.data.bindings.syntax().child(list, position).position);
    }

    containingDeclaration(): DeclarationRef | null {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const parent = view.data.bindings.parent(view.id);
        return parent === null ? null : issueCredential(view.data.refs.declaration, parent.position);
    }

    isPrivate(): boolean {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return legacyRestricted(view.data.bindings.syntax(), view.data.bindings.definition(view.id));
    }

    isReadonlyField(): boolean {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return legacyReadonlyField(view.data.bindings.syntax(), view.data.bindings.definition(view.id));
    }

    decorator(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        const site = legacyDecorator(view.data.bindings.syntax(), view.data.bindings.definition(view.id));
        return site === null ? null : issueCredential(view.data.refs.node, site.position);
    }

    nameNode(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return issueCredential(view.data.refs.node, view.data.bindings.nameNode(view.id).position);
    }
    name(): string {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return legacySpelling(view.data.bindings.syntax(), view.data.bindings.nameNode(view.id));
    }
    exported(): boolean {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return view.data.bindings.exported(view.id);
    }
    resultType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedDeclaration");
        return issueCredential(view.data.refs.type, view.data.headers.resultType(view.data.bindings.syntax(), view.id).position);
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
        return legacySpelling(view.data.bindings.syntax(), name);
    }

    declaration(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.declaration, view.record.declaration().position);
    }
    functionNode(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.node, view.record.functionNode().position);
    }
    body(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.node, view.record.body().position);
    }
    scope(): ScopeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.scope, view.data.bindings.blockScope(view.record.declaration()).position);
    }
    context(): ContextRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.context, view.data.bodies.contextOf(view.id).position);
    }
    callableType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.type, view.record.callableType().position);
    }
    resultType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedEntry");
        return issueCredential(view.data.refs.type, view.record.resultType().position);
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
        return issueCredential(view.data.refs.type, view.data.bodies.instance(key).argument(view.data.headers.types(), position).position);
    }

    containingType(): TypeRef | null {
        const view = readRecord(this, this.slot, "CheckedEntry");
        const declaration = view.record.declaration();
        const parent = view.data.bindings.parent(declaration);
        if (parent === null || legacyKind(view.data.bindings.syntax(), view.record.functionNode()).same(formStaticMethod)) return null;
        const context = view.data.bodies.context(view.data.bodies.contextOf(view.id));
        const key = context.specialization;
        const receiver = key === null ? view.data.headers.declaredType(view.data.bindings.syntax(), parent) : view.data.bodies.instance(key).receiver;
        if (receiver === null) throw new Error("Missing instance receiver");
        return issueCredential(view.data.refs.type, receiver.position);
    }
}
