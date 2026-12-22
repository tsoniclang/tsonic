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

export type ThreadCapability = "Sendable" | "Shareable";
export type TransferCapability = "Movable" | "Copyable" | "ImplicitlyCopyable";

function transferName(value: Transfer): TransferCapability {
    return value.implicit() ? "ImplicitlyCopyable" : value.moveOnly() ? "Movable" : "Copyable";
}

export type ArgumentAccess = "ReadArgument" | "MutArgument" | "OwnedArgument";

export function argumentAccess(mode: PassingMode): ArgumentAccess {
    if (mode.read()) return "ReadArgument";
    if (mode.mutable()) return "MutArgument";
    if (mode.owned()) return "OwnedArgument";
    throw new Error("Unknown argument access");
}

export type OriginShape = "Leaf" | "Subtree" | "Common";
export type ResultAccess = "Read" | "Mut" | "Value";

export function resultAccess(mode: ResultMode): ResultAccess {
    if (mode.value()) return "Value";
    if (mode.read()) return "Read";
    if (mode.mutable()) return "Mut";
    throw new Error("Unknown result mode");
}

export class CheckedRoot {
    readonly #data: borrow<ProgramData>;

    constructor(data: ProgramData) {
        this.#data = data;
    }

    kind(): "Application" | "Library" { return isLeft(this.#data.selected) ? "Application" : "Library"; }

    module(): ModuleRef {
        return issueCredential(this.#data.refs.module, leftValue(this.#data.selected).module);
    }

    entry(): EntryRef { return issueCredential(this.#data.refs.entry, leftValue(this.#data.selected).entry.index()); }
    libraryCount(): uint32 { return rightValue(this.#data.selected).count(); }

    libraryModule(position: uint32): ModuleRef {
        return issueCredential(this.#data.refs.module, rightValue(this.#data.selected).at(position));
    }
}

type StandardModule = "Core" | "Collections" | "Resources";

function standardName(library: Library): StandardModule {
    if (library.same(coreModule)) return "Core";
    if (library.same(collectionsModule)) return "Collections";
    if (library.same(resourcesModule)) return "Resources";
    throw new Error("Unknown standard module");
}

type CoreKind = "Scalar" | "Resource" | "Collection" | "Capability"
    | "ComptimeOperation" | "OverflowScope" | "MutableAccess" | "OriginContract"
    | "BorrowAccess" | "OwnedAccess" | "OperatorTable" | "ConstructorBound"
    | "PatternOperation" | "UnsafeOperation" | "MoveOperation" | "CopyOperation"
    | "ReferenceDecorator" | "DropDecorator" | "FinishDecorator";

export class CheckedCore {
    readonly #definition: CoreDeclaration;

    constructor(definition: CoreDeclaration) { this.#definition = definition; }

    name(): string { return this.#definition.name; }
    module(): StandardModule { return standardName(definingModule(this.#definition)); }
    kind(): CoreKind {
        if (this.#definition.isScalar()) return "Scalar";
        if (this.#definition.isResource()) return "Resource";
        if (this.#definition.isCollection()) return "Collection";
        if (this.#definition.isCapability()) return "Capability";
        if (this.#definition.isComptimeOperation()) return "ComptimeOperation";
        if (this.#definition.isOverflowScope()) return "OverflowScope";
        if (this.#definition.isMutableAccess()) return "MutableAccess";
        if (this.#definition.isOriginContract()) return "OriginContract";
        if (this.#definition.isBorrowAccess()) return "BorrowAccess";
        if (this.#definition.isOwnedAccess()) return "OwnedAccess";
        if (this.#definition.isOperatorTable()) return "OperatorTable";
        if (this.#definition.isConstructorBound()) return "ConstructorBound";
        if (this.#definition.isPatternOperation()) return "PatternOperation";
        if (this.#definition.isUnsafeOperation()) return "UnsafeOperation";
        if (this.#definition.isMoveOperation()) return "MoveOperation";
        if (this.#definition.isCopyOperation()) return "CopyOperation";
        if (this.#definition.isReferenceDecorator()) return "ReferenceDecorator";
        if (this.#definition.isDropDecorator()) return "DropDecorator";
        if (this.#definition.isFinishDecorator()) return "FinishDecorator";
        throw new Error("Unknown core role");
    }
    domain(): NumericKind { return numericName(this.#definition.domain()); }
}

export class CheckedLink {
    readonly #data: borrow<ProgramData>;
    readonly #binding: NamedLink;

    constructor(data: ProgramData, binding: owned<NamedLink>) {
        this.#data = data;
        this.#binding = binding;
    }

    standardModule(): StandardModule | null {
        const library = this.#binding.module.library;
        return library === null ? null : standardName(library);
    }

    source(): ModuleRef {
        const file = this.#binding.module.file;
        if (file === null) throw new Error("Not a source module");
        return issueCredential(this.#data.refs.module, file);
    }

    typeCore(): CoreRef | null {
        const binding = this.#data.bindings.linkCore(this.#binding);
        return binding !== null ? issueCredential(this.#data.refs.core, binding.id.position) : null;
    }

    valueCore(): CoreRef | null {
        const binding = this.#binding.value;
        const position = binding === null ? null : binding.corePosition();
        return position === null ? null : issueCredential(this.#data.refs.core, position);
    }

    typeDeclaration(): DeclarationRef | null {
        const target = this.#data.bindings.linkSource(this.#binding);
        return target === null ? null : issueCredential(this.#data.refs.declaration, target.owner.index());
    }

    valueCount(): uint32 {
        const binding = this.#binding.value;
        if (binding === null) return 0;
        if (binding.family !== null) return binding.family.count();
        return binding.firstSource() === null ? 0 : 1;
    }

    valueAt(position: uint32): DeclarationRef {
        const binding = this.#binding.value;
        if (binding === null) invalidRange("Missing source value");
        if (binding.family !== null) {
            return issueCredential(this.#data.refs.declaration, this.#data.bindings.overload(binding.family, position).index());
        }
        const first = binding.firstSource();
        if (first === null || position !== 0) invalidRange("Not a source declaration");
        return issueCredential(this.#data.refs.declaration, first.index());
    }
}

export class CheckedDeclaration {
    readonly #data: borrow<ProgramData>;
    readonly #id: DeclarationId;

    constructor(data: ProgramData, id: owned<DeclarationId>) {
        this.#data = data;
        this.#id = id;
    }

    module(): ModuleRef {
        const definition = this.#data.bindings.definition(this.#id);
        return issueCredential(this.#data.refs.module, this.#data.bindings.syntax().fileOf(definition).position);
    }
    definition(): NodeRef { return issueCredential(this.#data.refs.node, this.#data.bindings.definition(this.#id).index()); }
    functionKind(): "Ordinary" | "Async" | "Generator" {
        const modifier = this.#data.bindings.syntax().functionModifier(this.#data.bindings.definition(this.#id));
        return modifier === null ? "Ordinary" : modifier.generator ? "Generator" : "Async";
    }
    external(): ExternalContract | null {
        const definition = this.#data.bindings.definition(this.#id);
        const position = this.#data.headers.external.lookup(definition);
        if (position === null) return null;
        return new ExternalContract(this.#data.bindings.syntax().external(position));
    }
    declaredType(): TypeRef { return issueCredential(this.#data.refs.type, this.#data.headers.declaredType(this.#data.bindings.syntax(), this.#id).index()); }
    fieldAccess(): ResultAccess {
        const bindings: borrow<Bindings> = this.#data.bindings;
        const syntax = bindings.syntax();
        const field = bindings.definition(this.#id);
        if (!syntax.kind(field).same(formField)) throw new Error("Not a field declaration");
        return resultAccess(this.#data.headers.loanAccess(bindings, syntax.fieldType(field)));
    }
    typeParameterCount(): uint32 {
        return this.#data.bindings.syntax().typeParameterCount(this.#data.bindings.definition(this.#id));
    }

    typeParameter(position: uint32): NodeRef {
        const list = this.#data.bindings.syntax().typeParameters(this.#data.bindings.definition(this.#id));
        if (list === null) invalidRange("No type parameters");
        return issueCredential(this.#data.refs.node, this.#data.bindings.syntax().child(list, position).index());
    }

    containingDeclaration(): DeclarationRef | null {
        const parent = this.#data.bindings.parent(this.#id);
        return parent === null ? null : issueCredential(this.#data.refs.declaration, parent.index());
    }

    isPrivate(): boolean { return this.#data.bindings.syntax().restricted(this.#data.bindings.definition(this.#id)); }

    isReadonlyField(): boolean { return this.#data.bindings.syntax().readonlyField(this.#data.bindings.definition(this.#id)); }

    decorator(): NodeRef | null {
        const site = this.#data.bindings.syntax().decorator(this.#data.bindings.definition(this.#id));
        return site === null ? null : issueCredential(this.#data.refs.node, site.index());
    }

    nameNode(): NodeRef { return issueCredential(this.#data.refs.node, this.#data.bindings.nameNode(this.#id).index()); }
    name(): string { return this.#data.bindings.syntax().spelling(this.#data.bindings.nameNode(this.#id)); }
    exported(): boolean { return this.#data.bindings.exported(this.#id); }
    resultType(): TypeRef { return issueCredential(this.#data.refs.type, this.#data.headers.resultType(this.#data.bindings.syntax(), this.#id).index()); }
}

function staticBits(types: Types, id: TypeId): NumericBits {
    const value = types.staticValue(id);
    if (value === true || value === false) throw new Error("Not a static integer");
    return value.bits;
}

export class CheckedType {
    readonly #data: borrow<ProgramData>;
    readonly #id: TypeId;

    constructor(data: ProgramData, id: owned<TypeId>) {
        this.#data = data;
        this.#id = id;
    }

    kind(): TypeKind { return typeName(this.#data.headers.types().kind(this.#id)); }

    fieldCount(): uint32 {
        return this.#data.bindings.fieldCount(this.#data.headers.types().nominalOwner(this.#id));
    }

    fieldAt(position: uint32): DeclarationRef {
        const owner = this.#data.headers.types().nominalOwner(this.#id);
        return issueCredential(this.#data.refs.declaration, this.#data.bindings.fieldAt(owner, position).index());
    }

    fieldType(position: uint32): TypeRef | null {
        const headers: borrow<Headers> = this.#data.headers;
        const owner = headers.types().nominalOwner(this.#id);
        const field = this.#data.bindings.fieldAt(owner, position);
        const type = headers.component(this.#data.bindings, this.#id, field);
        return type === null ? null : issueCredential(this.#data.refs.type, type.index());
    }

    requiresFinish(): boolean {
        const headers: borrow<Headers> = this.#data.headers;
        return headers.requiresFinish(headers.types().nominalOwner(this.#id));
    }

    dropHook(): DeclarationRef | null {
        const headers: borrow<Headers> = this.#data.headers;
        const hook = headers.dropHook(headers.types().nominalOwner(this.#id));
        return hook === null ? null : issueCredential(this.#data.refs.declaration, hook.index());
    }

    dropEntry(): EntryRef | null {
        const types = this.#data.headers.types();
        const hook = this.#data.headers.dropHook(types.nominalOwner(this.#id));
        if (hook === null || types.open(this.#id)) return null;
        const bodies: borrow<Bodies> = this.#data.bodies;
        let entry = bodies.entryFor(hook);
        if (this.#data.bindings.syntax().isTemplate(hook.index())) {
            const key = types.sequence(null, this.#id);
            entry = key === null ? null : bodies.instanceEntry(hook, key);
        }
        return entry === null ? null : issueCredential(this.#data.refs.entry, entry.index());
    }

    nominalCapability(): TransferCapability { return transferName(this.#data.headers.types().nominalCapability(this.#id)); }

    requiresThreadCapability(requirement: ThreadCapability): boolean {
        const types = this.#data.headers.types();
        const variable = types.variable(this.#id);
        return types.threadBound(variable.declaration, variable.position, requirement === "Sendable" ? sendable : shareable);
    }

    variableCapability(): TransferCapability | null {
        const types = this.#data.headers.types();
        const variable = types.variable(this.#id);
        const capability = types.transferBound(variable.declaration, variable.position);
        return capability === null ? null : transferName(capability);
    }

    staticDomain(): TypeRef | null {
        const domain = this.#data.headers.types().staticDomain(this.#id);
        return domain === null ? null : issueCredential(this.#data.refs.type, domain.index());
    }

    staticBoolean(): boolean {
        const value = this.#data.headers.types().staticValue(this.#id);
        if (value !== true && value !== false) throw new Error("Not a static boolean");
        return value;
    }

    staticLow(): uint32 { return staticBits(this.#data.headers.types(), this.#id).low; }
    staticHigh(): uint32 { return staticBits(this.#data.headers.types(), this.#id).high; }

    constructorArity(): uint32 { return this.#data.headers.types().constructorArity(this.#id); }

    constructorDeclaration(): DeclarationRef {
        const owner = this.#data.headers.types().constructorInfo(this.#id).declaration;
        return issueCredential(this.#data.refs.declaration, owner.index());
    }

    applicationHead(): TypeRef {
        const head = this.#data.headers.types().applicationHead(this.#id);
        return issueCredential(this.#data.refs.type, head.index());
    }

    selfOwner(): DeclarationRef {
        const owner = this.#data.headers.types().selfOwner(this.#id);
        return issueCredential(this.#data.refs.declaration, owner.index());
    }

    nominalDeclaration(): DeclarationRef {
        const owner = this.#data.headers.types().nominalOwner(this.#id);
        return issueCredential(this.#data.refs.declaration, owner.index());
    }

    typeArgumentCount(): uint32 { return this.#data.headers.types().argumentCount(this.#id); }

    typeArgument(position: uint32): TypeRef {
        const type = this.#data.headers.types().argument(this.#id, position);
        return issueCredential(this.#data.refs.type, type.index());
    }

    variableOwner(): DeclarationRef {
        const variable = this.#data.headers.types().variable(this.#id);
        return issueCredential(this.#data.refs.declaration, variable.declaration.index());
    }

    variablePosition(): uint32 { return this.#data.headers.types().variable(this.#id).position; }

    parameterCount(): uint32 { return this.#data.headers.types().parameterCount(this.#id); }

    parameterAccess(position: uint32): ArgumentAccess {
        return argumentAccess(this.#data.headers.types().parameterAccess(this.#id, position));
    }

    parameterType(position: uint32): TypeRef {
        const parameter = this.#data.headers.types().parameterType(this.#id, position);
        return issueCredential(this.#data.refs.type, parameter.index());
    }

    alternativeCount(): uint32 { return this.#data.headers.types().alternativeCount(this.#id); }

    alternative(position: uint32): TypeRef {
        const type = this.#data.headers.types().alternative(this.#id, position);
        return issueCredential(this.#data.refs.type, type.index());
    }

    resultAccess(): ResultAccess {
        return resultAccess(this.#data.headers.types().resultBinding(this.#id).access);
    }

    originCount(): uint32 {
        return this.#data.headers.types().resultBinding(this.#id).count();
    }

    originAccess(position: uint32): ResultAccess {
        return resultAccess(this.#data.headers.types().resultBinding(this.#id).at(position).access);
    }

    originShape(position: uint32): OriginShape {
        const extent = this.#data.headers.types().resultBinding(this.#id).at(position).shape;
        if (extent.leaf()) return "Leaf";
        if (extent.common()) return "Common";
        if (extent.subtree()) return "Subtree";
        throw new Error("Unknown origin extent");
    }

    originInputDepth(position: uint32): uint32 | null {
        return this.#data.headers.types().resultBinding(this.#id).at(position).inputDepth;
    }

    originCarried(position: uint32): boolean {
        return this.#data.headers.types().resultBinding(this.#id).at(position).carried;
    }

    originParameter(position: uint32): uint32 | null {
        return this.#data.headers.types().resultBinding(this.#id).at(position).parameter;
    }

    originFieldCount(position: uint32): uint32 {
        return this.#data.headers.types().resultBinding(this.#id).at(position).fieldCount();
    }

    originField(position: uint32, depth: uint32): DeclarationRef {
        const binding = this.#data.headers.types().resultBinding(this.#id);
        return issueCredential(this.#data.refs.declaration, binding.field(position, depth).index());
    }

    resultType(): TypeRef {
        const result = this.#data.headers.types().resultType(this.#id);
        return issueCredential(this.#data.refs.type, result.index());
    }
}

export class CheckedEntry {
    readonly #data: borrow<ProgramData>;
    readonly #id: EntryId;
    readonly #record: CheckedBody;

    constructor(data: ProgramData, id: owned<EntryId>) {
        this.#data = data;
        this.#id = id;
        this.#record = data.bodies.entry(id);
    }

    name(): string {
        const name = this.#data.bindings.nameNode(this.#record.declaration());
        return this.#data.bindings.syntax().spelling(name);
    }

    declaration(): DeclarationRef { return issueCredential(this.#data.refs.declaration, this.#record.declaration().index()); }
    functionNode(): NodeRef { return issueCredential(this.#data.refs.node, this.#record.functionNode().index()); }
    body(): NodeRef { return issueCredential(this.#data.refs.node, this.#record.body().index()); }
    scope(): ScopeRef { return issueCredential(this.#data.refs.scope, this.#data.bindings.blockScope(this.#record.declaration()).index()); }
    context(): ContextRef { return issueCredential(this.#data.refs.context, this.#data.bodies.contextOf(this.#id).index()); }
    callableType(): TypeRef { return issueCredential(this.#data.refs.type, this.#record.callableType().index()); }
    resultType(): TypeRef { return issueCredential(this.#data.refs.type, this.#record.resultType().index()); }

    typeArgumentCount(): uint32 {
        const context = this.#data.bodies.context(this.#data.bodies.contextOf(this.#id));
        const key = context.specialization;
        return key === null ? 0 : this.#data.bodies.instance(key).argumentCount();
    }

    typeArgument(position: uint32): TypeRef {
        const context = this.#data.bodies.context(this.#data.bodies.contextOf(this.#id));
        const key = context.specialization;
        if (key === null) invalidRange("No entry arguments");
        return issueCredential(this.#data.refs.type, this.#data.bodies.instance(key).argument(this.#data.headers.types(), position).index());
    }

    containingType(): TypeRef | null {
        const declaration = this.#record.declaration();
        const parent = this.#data.bindings.parent(declaration);
        if (parent === null || this.#data.bindings.syntax().kind(this.#record.functionNode()).same(formStaticMethod)) return null;
        const context = this.#data.bodies.context(this.#data.bodies.contextOf(this.#id));
        const key = context.specialization;
        const receiver = key === null ? this.#data.headers.declaredType(this.#data.bindings.syntax(), parent) : this.#data.bodies.instance(key).receiver;
        if (receiver === null) throw new Error("Missing instance receiver");
        return issueCredential(this.#data.refs.type, receiver.index());
    }
}
