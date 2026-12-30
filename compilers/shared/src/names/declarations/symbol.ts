import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Error, invalidRange, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../../platform/list.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { DeclarationId, DeclarationList, Declaration } from "./declaration.js";
import { CoreDeclaration } from "./core.js";

export class DeclaredType implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly site: NodeId;

    constructor(owner: DeclarationId, site: NodeId) {
        this.owner = owner;
        this.site = site;
    }
}

// The three declarations resolved together for a request for a public graph.
export class GraphNames implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly result: DeclaredType;
    readonly reference: DeclaredType;
    readonly arrow: DeclaredType;

    constructor(site: NodeId, result: DeclaredType, reference: DeclaredType, arrow: DeclaredType) {
        this.site = site;
        this.result = result;
        this.reference = reference;
        this.arrow = arrow;
    }

    same(other: GraphNames): boolean {
        return (
            this.result.owner.same(other.result.owner) &&
            this.reference.owner.same(other.reference.owner) &&
            this.arrow.owner.same(other.arrow.owner)
        );
    }
}

export class TypeBinder implements ImplicitlyCopyable {
    readonly declaration: DeclaredType;
    readonly position: uint32;

    constructor(declaration: DeclaredType, position: uint32) {
        this.declaration = declaration;
        this.position = position;
    }
}

export type TypeBinding = DeclaredType | TypeBinder;
export type TypeTarget = TypeBinding | CoreDeclaration;

export function typeSource(binding: TypeBinding): DeclaredType {
    return is<TypeBinder>(binding) ? binding.declaration : binding;
}

// The common one-member family needs no list. A published subset is a family
// in the same store, never a filter applied at call selection.
export class Family implements ImplicitlyCopyable {
    readonly first: DeclarationId;
    readonly rest: Id<DeclarationList> | null;
    private readonly width: uint32;

    constructor(first: DeclarationId, rest: Id<DeclarationList> | null, width: uint32) {
        this.first = first;
        this.rest = rest;
        this.width = width;
    }

    static single(first: DeclarationId): Family {
        return new Family(first, null, 1);
    }
    count(): uint32 {
        return this.width;
    }
}

export class Families {
    private tails: List<DeclarationList>;

    constructor() {
        this.tails = createList<DeclarationList>();
    }

    at(family: Family, position: uint32): DeclarationId {
        if (position === 0) {
            return family.first;
        }
        const rest = family.rest;
        if (rest === null || position >= family.count()) {
            invalidRange("Invalid overload");
        }
        return rowAt(this.tails, rest.position).at(position - 1);
    }

    extend(this: mut<Families>, family: Family, id: DeclarationId): Family {
        const key = family.rest ?? new Id<DeclarationList>(rowCount(this.tails));
        if (family.rest === null) {
            appendRow(this.tails, new IdList<Declaration>());
        }
        let members = editRow(this.tails, key.position);
        if (members.count() !== family.count() - 1) {
            throw new Error("Stale overload family");
        }
        members.append(id);
        return new Family(family.first, key, family.count() + 1);
    }
}

export class ClassValue implements ImplicitlyCopyable {
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        this.owner = owner;
    }
}

export class ConstantValue implements ImplicitlyCopyable {
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        this.owner = owner;
    }
}

export class LocalValue implements ImplicitlyCopyable {
    readonly site: NodeId;

    constructor(site: NodeId) {
        this.site = site;
    }
}

// `slot` is the position in the signature.
export class ParameterValue implements ImplicitlyCopyable {
    readonly slot: uint32;

    constructor(slot: uint32) {
        this.slot = slot;
    }
}

// An `ast` parameter, by its position among those of the function. It is no local and is never captured.
export class QuotedValue implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

export class BinderValue implements ImplicitlyCopyable {
    readonly site: NodeId;

    constructor(site: NodeId) {
        this.site = site;
    }
}

// `import * as n`: a name for a module, not a value.
export class NamespaceValue implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly module: Id<SyntaxFile>;
    readonly typeOnly: boolean;

    constructor(site: NodeId, module: Id<SyntaxFile>, typeOnly: boolean) {
        this.site = site;
        this.module = module;
        this.typeOnly = typeOnly;
    }
}

export class NativeValue implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly file: uint32;
    constructor(position: uint32, file: uint32) {
        this.position = position;
        this.file = file;
    }
}

export type SourceValue = Family | ClassValue | ConstantValue;
export type ValueBinding =
    | SourceValue
    | CoreDeclaration
    | LocalValue
    | ParameterValue
    | QuotedValue
    | BinderValue
    | NamespaceValue
    | NativeValue;

export function firstSource(value: ValueBinding | null): DeclarationId | null {
    if (is<Family>(value)) {
        return value.first;
    }
    if (is<ClassValue>(value)) {
        return value.owner;
    }
    if (is<ConstantValue>(value)) {
        return value.owner;
    }
    return null;
}

// Whether two names that are exported mean the same declaration.
export function sameType(left: TypeTarget | null, right: TypeTarget | null): boolean {
    if (is<DeclaredType>(left)) {
        return is<DeclaredType>(right) && left.site.same(right.site);
    }
    return is<CoreDeclaration>(left) && is<CoreDeclaration>(right) && left.id.same(right.id);
}

export function sameValue(left: ValueBinding | null, right: ValueBinding | null): boolean {
    if (is<NativeValue>(left)) {
        return is<NativeValue>(right) && left.position === right.position;
    }
    if (is<CoreDeclaration>(left)) {
        return is<CoreDeclaration>(right) && left.id.same(right.id);
    }
    if (is<Family>(left) && is<Family>(right) && left.count() !== right.count()) {
        return false;
    }
    const first = firstSource(left);
    const second = firstSource(right);
    return first !== null && second !== null && first.same(second);
}

export class Targets implements ImplicitlyCopyable {
    readonly type: TypeTarget | null;
    readonly value: ValueBinding | null;

    constructor(type: TypeTarget | null, value: ValueBinding | null) {
        this.type = type;
        this.value = value;
    }
}

export class NamedLink implements ImplicitlyCopyable {
    readonly type: TypeTarget | null;
    readonly value: ValueBinding | null;

    constructor(type: TypeTarget | null, value: ValueBinding | null) {
        if (type === null && value === null) {
            throw new Error("Empty named binding");
        }
        this.type = type;
        this.value = value;
    }
}

export type InputSource = LocalValue | ConstantValue | ParameterValue;

export class StaticInput implements ImplicitlyCopyable {
    readonly binder: NodeId | null;

    constructor(binder: NodeId | null) {
        this.binder = binder;
    }
}

export const extentInput = new StaticInput(null);
