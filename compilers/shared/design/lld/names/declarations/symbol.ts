/** [lld]
 * Data and work: Closed type and value targets, families and static input alternatives
 * Excludes: candidate choice
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { DeclarationId, DeclarationList } from "./declaration.js";
import { CoreDeclaration } from "./core.js";

export class DeclaredType implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly site: NodeId;

    constructor(owner: DeclarationId, site: NodeId) {
        design();
    }
}

export class GraphNames implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly result: DeclaredType;
    readonly reference: DeclaredType;
    readonly arrow: DeclaredType;

    constructor(site: NodeId, result: DeclaredType, reference: DeclaredType, arrow: DeclaredType) {
        design();
    }

    same(other: GraphNames): boolean {
        design();
    }
}

export class TypeBinder implements ImplicitlyCopyable {
    readonly declaration: DeclaredType;
    readonly position: uint32;

    constructor(declaration: DeclaredType, position: uint32) {
        design();
    }
}

export type TypeBinding = DeclaredType | TypeBinder;
export type TypeTarget = TypeBinding | CoreDeclaration;

export function typeSource(binding: TypeBinding): DeclaredType {
    design();
}

export class Family implements ImplicitlyCopyable {
    readonly first: DeclarationId;
    readonly rest: Id<DeclarationList> | null;

    constructor(first: DeclarationId, rest: Id<DeclarationList> | null, width: uint32) {
        design();
    }

    static single(first: DeclarationId): Family {
        design();
    }
    count(): uint32 {
        design();
    }
}

export class Families {
    constructor() {
        design();
    }

    at(family: Family, position: uint32): DeclarationId {
        design();
    }

    extend(this: mut<Families>, family: Family, id: DeclarationId): Family {
        design();
    }
}

export class ClassValue implements ImplicitlyCopyable {
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        design();
    }
}

export class ConstantValue implements ImplicitlyCopyable {
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        design();
    }
}

export class LocalValue implements ImplicitlyCopyable {
    readonly site: NodeId;

    constructor(site: NodeId) {
        design();
    }
}

export class ParameterValue implements ImplicitlyCopyable {
    readonly slot: uint32;

    constructor(slot: uint32) {
        design();
    }
}

export class QuotedValue implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

export class BinderValue implements ImplicitlyCopyable {
    readonly site: NodeId;

    constructor(site: NodeId) {
        design();
    }
}

export class NamespaceValue implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly module: Id<SyntaxFile>;
    readonly typeOnly: boolean;

    constructor(site: NodeId, module: Id<SyntaxFile>, typeOnly: boolean) {
        design();
    }
}

/** [lld]
 * A group usable by binds. Preserve its defining file through imports
 * and forwarding so a value use can name the original omitted export.
 */
export class NativeValue implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly file: uint32;
    constructor(position: uint32, file: uint32) {
        design();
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
    design();
}

export function sameType(left: TypeTarget | null, right: TypeTarget | null): boolean {
    design();
}

export function sameValue(left: ValueBinding | null, right: ValueBinding | null): boolean {
    design();
}

export class Targets implements ImplicitlyCopyable {
    readonly type: TypeTarget | null;
    readonly value: ValueBinding | null;

    constructor(type: TypeTarget | null, value: ValueBinding | null) {
        design();
    }
}

export class NamedLink implements ImplicitlyCopyable {
    readonly type: TypeTarget | null;
    readonly value: ValueBinding | null;

    constructor(type: TypeTarget | null, value: ValueBinding | null) {
        design();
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
