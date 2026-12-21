import { isLeft, leftValue, rightValue } from "../platform/choice.js";
import type { OriginShape, ResultAccess } from "../types/origins.js";
import type { ExternalContract } from "../model/external.js";
import type { NumericBits } from "../platform/bits.js";
import type { NamedLink } from "../binding/links.js";
import type { CheckedBody } from "../check/contexts.js";
import { definingModule, type CoreDeclaration, type NumericKind, type StandardModule, type ThreadCapability, type TransferCapability } from "../model/core.js";
import type { DeclarationId, EntryId, TypeId } from "../model/ids.js";
import { type uint32 } from "../platform/core.js";
import type { ArgumentAccess, TypeKind } from "../types/formation.js";
import type { ProgramData } from "./data.js";
import type { CoreRef, ContextRef, DeclarationRef, EntryRef, ModuleRef, NodeRef, ScopeRef, TypeRef } from "./references.js";

export class CheckedRoot {
    readonly #data: ProgramData;

    constructor(data: ProgramData) {
        this.#data = data;
    }

    kind(): "Application" | "Library" { return isLeft(this.#data.selected) ? "Application" : "Library"; }

    module(): ModuleRef {
        return this.#data.refs.module.issue(leftValue(this.#data.selected).module);
    }

    entry(): EntryRef { return this.#data.refs.entry.issue(leftValue(this.#data.selected).entry.index()); }
    libraryCount(): uint32 { return rightValue(this.#data.selected).count(); }

    libraryModule(position: uint32): ModuleRef {
        return this.#data.refs.module.issue(rightValue(this.#data.selected).at(position));
    }
}

export class CheckedCore {
    readonly #definition: CoreDeclaration;

    constructor(definition: CoreDeclaration) { this.#definition = definition; }

    name(): string { return this.#definition.name; }
    module(): StandardModule { return definingModule(this.#definition); }
    kind(): CoreDeclaration["kind"] { return this.#definition.kind; }
    domain(): NumericKind {
        if (this.#definition.kind !== "Scalar") throw new Error("Not a scalar");
        return this.#definition.domain;
    }
}

export class CheckedLink {
    readonly #data: ProgramData;
    readonly #binding: NamedLink;

    constructor(data: ProgramData, binding: NamedLink) {
        this.#data = data;
        this.#binding = binding;
    }

    standardModule(): StandardModule | null {
        const module = this.#binding.module;
        return module === "Core" || module === "Collections" || module === "Resources" ? module : null;
    }

    source(): ModuleRef {
        if (this.#binding.module === "Core" || this.#binding.module === "Collections" || this.#binding.module === "Resources") throw new Error("Not a source module");
        return this.#data.refs.module.issue(this.#binding.module);
    }

    typeCore(): CoreRef | null {
        const binding = this.#binding.type;
        return binding !== null && binding.kind !== "Source" ? this.#data.refs.core.issue(binding.position) : null;
    }

    valueCore(): CoreRef | null {
        const binding = this.#binding.value;
        return binding === null || binding.kind === "Family" || binding.kind === "Constructor" || binding.kind === "Constant" ? null : this.#data.refs.core.issue(binding.position);
    }

    typeDeclaration(): DeclarationRef | null {
        const target = this.#binding.type;
        return target?.kind !== "Source" ? null : this.#data.refs.declaration.issue(target.owner.index());
    }

    valueCount(): uint32 {
        const binding = this.#binding.value;
        return binding?.kind === "Constructor" || binding?.kind === "Constant" ? 1 : binding?.kind === "Family" ? binding.count() : 0;
    }

    valueAt(position: uint32): DeclarationRef {
        const family = this.#binding.value;
        if ((family?.kind === "Constructor" || family?.kind === "Constant") && position === 0) return this.#data.refs.declaration.issue(family.owner.index());
        if (family?.kind !== "Family") throw new RangeError("Not a source family");
        return this.#data.refs.declaration.issue(family.at(position).index());
    }
}

export class CheckedDeclaration {
    readonly #data: ProgramData;
    readonly #id: DeclarationId;

    constructor(data: ProgramData, id: DeclarationId) {
        this.#data = data;
        this.#id = id;
    }

    module(): ModuleRef {
        const definition = this.#data.bindings.definition(this.#id);
        return this.#data.refs.module.issue(this.#data.syntax.fileOf(definition).position);
    }
    definition(): NodeRef { return this.#data.refs.node.issue(this.#data.bindings.definition(this.#id).index()); }
    functionKind(): "Ordinary" | "Async" | "Generator" {
        return this.#data.syntax.functionKind(this.#data.bindings.definition(this.#id));
    }
    external(): ExternalContract | null { return this.#data.headers.external.contract(this.#data.syntax, this.#id); }
    declaredType(): TypeRef { return this.#data.refs.type.issue(this.#data.headers.declaredType(this.#id).index()); }
    typeParameterCount(): uint32 {
        return this.#data.syntax.typeParameterCount(this.#data.bindings.definition(this.#id));
    }

    typeParameter(position: uint32): NodeRef {
        const list = this.#data.syntax.typeParameters(this.#data.bindings.definition(this.#id));
        if (list === null) throw new RangeError("No type parameters");
        return this.#data.refs.node.issue(this.#data.syntax.child(list, position).index());
    }

    containingDeclaration(): DeclarationRef | null {
        const parent = this.#data.bindings.parent(this.#id);
        return parent === null ? null : this.#data.refs.declaration.issue(parent.index());
    }

    isPrivate(): boolean { return this.#data.syntax.restricted(this.#data.bindings.definition(this.#id)); }

    isReadonlyField(): boolean { return this.#data.syntax.readonlyField(this.#data.bindings.definition(this.#id)); }

    decorator(): NodeRef | null {
        const site = this.#data.syntax.decorator(this.#data.bindings.definition(this.#id));
        return site === null ? null : this.#data.refs.node.issue(site.index());
    }

    nameNode(): NodeRef { return this.#data.refs.node.issue(this.#data.bindings.nameNode(this.#id).index()); }
    name(): string { return this.#data.syntax.spelling(this.#data.bindings.nameNode(this.#id)); }
    exported(): boolean { return this.#data.bindings.exported(this.#data.syntax, this.#id); }
    resultType(): TypeRef { return this.#data.refs.type.issue(this.#data.headers.resultType(this.#id).index()); }
}

export class CheckedType {
    readonly #data: ProgramData;
    readonly #id: TypeId;

    constructor(data: ProgramData, id: TypeId) {
        this.#data = data;
        this.#id = id;
    }

    kind(): TypeKind { return this.#data.headers.types().kind(this.#id); }

    requiresFinish(): boolean {
        const headers = this.#data.headers;
        return headers.requiresFinish(headers.types().nominalOwner(this.#id));
    }

    dropHook(): DeclarationRef | null {
        const headers = this.#data.headers;
        const hook = headers.dropHook(headers.types().nominalOwner(this.#id));
        return hook === null ? null : this.#data.refs.declaration.issue(hook.index());
    }

    dropEntry(): EntryRef | null {
        const types = this.#data.headers.types();
        const hook = this.#data.headers.dropHook(types.nominalOwner(this.#id));
        if (hook === null || types.open(this.#id)) return null;
        const bodies = this.#data.bodies;
        let entry = bodies.entryFor(hook);
        if (this.#data.syntax.isTemplate(hook.index())) {
            const key = types.sequence(null, this.#id);
            entry = key === null ? null : bodies.instanceEntry(hook, key);
        }
        return entry === null ? null : this.#data.refs.entry.issue(entry.index());
    }

    nominalCapability(): TransferCapability { return this.#data.headers.types().nominalCapability(this.#id); }

    requiresThreadCapability(requirement: ThreadCapability): boolean {
        const types = this.#data.headers.types();
        const variable = types.variable(this.#id);
        return types.threadBound(variable.declaration, variable.position, requirement);
    }

    variableCapability(): TransferCapability | null {
        const types = this.#data.headers.types();
        const variable = types.variable(this.#id);
        return types.transferBound(variable.declaration, variable.position);
    }

    staticDomain(): TypeRef | null {
        const domain = this.#data.headers.types().staticDomain(this.#id);
        return domain === null ? null : this.#data.refs.type.issue(domain.index());
    }

    staticBoolean(): boolean {
        const value = this.#data.headers.types().staticValue(this.#id);
        if (value !== true && value !== false) throw new Error("Not a static boolean");
        return value;
    }

    #staticBits(): NumericBits {
        const value = this.#data.headers.types().staticValue(this.#id);
        if (value === true || value === false) throw new Error("Not a static integer");
        return value.bits;
    }

    staticLow(): uint32 { return this.#staticBits().low; }
    staticHigh(): uint32 { return this.#staticBits().high; }

    constructorArity(): uint32 { return this.#data.headers.types().constructorArity(this.#id); }

    constructorDeclaration(): DeclarationRef {
        const owner = this.#data.headers.types().constructorInfo(this.#id).declaration;
        return this.#data.refs.declaration.issue(owner.index());
    }

    applicationHead(): TypeRef {
        const head = this.#data.headers.types().applicationHead(this.#id);
        return this.#data.refs.type.issue(head.index());
    }

    selfOwner(): DeclarationRef {
        const owner = this.#data.headers.types().selfOwner(this.#id);
        return this.#data.refs.declaration.issue(owner.index());
    }

    nominalDeclaration(): DeclarationRef {
        const owner = this.#data.headers.types().nominalOwner(this.#id);
        return this.#data.refs.declaration.issue(owner.index());
    }

    typeArgumentCount(): uint32 { return this.#data.headers.types().argumentCount(this.#id); }

    typeArgument(position: uint32): TypeRef {
        const type = this.#data.headers.types().argument(this.#id, position);
        return this.#data.refs.type.issue(type.index());
    }

    variableOwner(): DeclarationRef {
        const variable = this.#data.headers.types().variable(this.#id);
        return this.#data.refs.declaration.issue(variable.declaration.index());
    }

    variablePosition(): uint32 { return this.#data.headers.types().variable(this.#id).position; }

    parameterCount(): uint32 { return this.#data.headers.types().parameterCount(this.#id); }

    parameterAccess(position: uint32): ArgumentAccess {
        return this.#data.headers.types().parameterAccess(this.#id, position);
    }

    parameterType(position: uint32): TypeRef {
        const parameter = this.#data.headers.types().parameterType(this.#id, position);
        return this.#data.refs.type.issue(parameter.index());
    }

    alternativeCount(): uint32 { return this.#data.headers.types().alternativeCount(this.#id); }

    alternative(position: uint32): TypeRef {
        const type = this.#data.headers.types().alternative(this.#id, position);
        return this.#data.refs.type.issue(type.index());
    }

    resultAccess(): ResultAccess {
        return this.#data.headers.types().resultBinding(this.#id).access;
    }

    originCount(): uint32 {
        return this.#data.headers.types().resultBinding(this.#id).count();
    }

    originAccess(position: uint32): ResultAccess {
        return this.#data.headers.types().resultBinding(this.#id).at(position).access;
    }

    originShape(position: uint32): OriginShape {
        return this.#data.headers.types().resultBinding(this.#id).at(position).shape;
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
        const origin = this.#data.headers.types().resultBinding(this.#id).at(position);
        return this.#data.refs.declaration.issue(origin.field(depth).index());
    }

    resultType(): TypeRef {
        const result = this.#data.headers.types().resultType(this.#id);
        return this.#data.refs.type.issue(result.index());
    }
}

export class CheckedEntry {
    readonly #data: ProgramData;
    readonly #id: EntryId;
    readonly #record: CheckedBody;

    constructor(data: ProgramData, id: EntryId) {
        this.#data = data;
        this.#id = id;
        this.#record = data.bodies.entry(id);
    }

    name(): string {
        const name = this.#data.bindings.nameNode(this.#record.declaration());
        return this.#data.syntax.spelling(name);
    }

    declaration(): DeclarationRef { return this.#data.refs.declaration.issue(this.#record.declaration().index()); }
    functionNode(): NodeRef { return this.#data.refs.node.issue(this.#record.functionNode().index()); }
    body(): NodeRef { return this.#data.refs.node.issue(this.#record.body().index()); }
    scope(): ScopeRef { return this.#data.refs.scope.issue(this.#record.scopes.first().index()); }
    context(): ContextRef { return this.#data.refs.context.issue(this.#data.bodies.contextOf(this.#id).index()); }
    callableType(): TypeRef { return this.#data.refs.type.issue(this.#record.callableType().index()); }
    resultType(): TypeRef { return this.#data.refs.type.issue(this.#record.resultType().index()); }

    typeArgumentCount(): uint32 {
        const instance = this.#data.bodies.context(this.#data.bodies.contextOf(this.#id)).instance;
        return instance?.argumentsList()?.count() ?? 0;
    }

    typeArgument(position: uint32): TypeRef {
        const instance = this.#data.bodies.context(this.#data.bodies.contextOf(this.#id)).instance;
        const argumentsList = instance?.argumentsList() ?? null;
        if (argumentsList === null) throw new RangeError("No entry arguments");
        return this.#data.refs.type.issue(argumentsList.at(position).index());
    }

    containingType(): TypeRef | null {
        const declaration = this.#record.declaration();
        const parent = this.#data.bindings.parent(declaration);
        if (parent === null || this.#data.syntax.kind(this.#record.functionNode()) === "StaticMethod") return null;
        const context = this.#data.bodies.context(this.#data.bodies.contextOf(this.#id));
        const receiver = context.instance === null ? this.#data.headers.declaredType(parent) : context.instance.receiver;
        if (receiver === null) throw new Error("Missing instance receiver");
        return this.#data.refs.type.issue(receiver.index());
    }
}
