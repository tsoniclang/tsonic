/** [lld]
 * Data and work: Type cases, interned row, typed ids, argument ranges, access and partition
 * Excludes: constructing a second identity from an ordinal
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Library, ThreadCapability } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import { type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { Kind } from "../domains/domains.js";
import { mutableMode, readMode, type ResultBindingId, type ResultMode, valueMode } from "./origins.js";
import type { RecordNames } from "../domains/steps.js";

export type TypeId = Id<TypeRow>;
export type TypeList = IdList<TypeRow>;

export function sameTypeId(left: TypeId | null, right: TypeId | null): boolean {
    design();
}

export class PassingMode implements ImplicitlyCopyable {
    private readonly access: ResultMode;

    constructor(access: ResultMode) {
        this.access = access;
    }
    read(): boolean {
        design();
    }
    mutable(): boolean {
        design();
    }
    owned(): boolean {
        design();
    }
    same(other: PassingMode): boolean {
        design();
    }
    local(): ResultMode {
        design();
    }
}

export const readPassing = new PassingMode(readMode);
export const mutablePassing = new PassingMode(mutableMode);
export const ownedPassing = new PassingMode(valueMode);

export class ParameterList {
    constructor() {
        design();
    }

    clear(this: mut<ParameterList>): void {
        design();
    }

    append(this: mut<ParameterList>, type: TypeId, access: PassingMode): void {
        design();
    }

    types(): borrow<TypeList> {
        design();
    }
    access(position: uint32): PassingMode {
        design();
    }
}

export class Partition implements ImplicitlyCopyable {
    readonly matched: TypeId;
    readonly remaining: TypeId;

    constructor(matched: TypeId, remaining: TypeId) {
        design();
    }
}

/** [lld] A nonempty interned range. Its first position identifies the whole ordered list. */
export class Quotes implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    readonly firstSite: uint32;
    constructor(first: uint32, count: uint32, firstSite: uint32) {
        design();
    }
}

export class TypeRange implements ImplicitlyCopyable {
    readonly domain: uint32;
    readonly start: uint32;
    readonly count: uint32;

    readonly open: boolean;
    readonly patterned: boolean;

    constructor(domain: uint32, start: uint32, count: uint32, open: boolean, patterned: boolean) {
        this.patterned = patterned;
        this.open = open;
        this.domain = domain;
        this.start = start;
        this.count = count;
    }
}

export const noArguments = new TypeRange(0, 0, 0, false, false);

export class Input implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: PassingMode;

    constructor(type: TypeId, access: PassingMode) {
        design();
    }
}

export class Passing implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly hasMutable: boolean;
    readonly hasOwned: boolean;

    constructor(start: uint32, hasMutable: boolean, hasOwned: boolean) {
        design();
    }
}

export class Signature implements ImplicitlyCopyable {
    readonly inputs: TypeRange;
    readonly passing: Passing;
    readonly result: TypeId;
    readonly binding: ResultBindingId;

    constructor(inputs: TypeRange, passing: Passing, result: TypeId, binding: ResultBindingId) {
        design();
    }
}

export class Primitive implements ImplicitlyCopyable {
    readonly domain: Kind;

    constructor(domain: Kind) {
        design();
    }
}

export class Wildcard implements ImplicitlyCopyable {}

export class SelfType implements ImplicitlyCopyable {
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        design();
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly position: uint32;
    readonly asked: boolean;

    constructor(declaration: DeclarationId, position: uint32, asked: boolean) {
        design();
    }
}

export class ConstructorType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly arity: uint32;
    readonly template: TypeId;

    constructor(declaration: DeclarationId, arity: uint32, template: TypeId) {
        design();
    }
}

export class Application implements ImplicitlyCopyable {
    readonly head: TypeId;
    readonly actuals: TypeRange;

    constructor(head: TypeId, actuals: TypeRange) {
        design();
    }
}

export class StaticCalculation implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly site: uint32;
    readonly domain: TypeId;
    readonly slot: uint32;
    readonly parameter: Variable | null;

    constructor(declaration: DeclarationId, site: uint32, domain: TypeId, slot: uint32, parameter: Variable | null) {
        design();
    }
}

export class StaticValue implements ImplicitlyCopyable {
    readonly domain: TypeId;
    readonly bits: NumericBits;

    constructor(domain: TypeId, bits: NumericBits) {
        design();
    }
}

export class ClassType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;
    readonly fixed: boolean;

    constructor(declaration: DeclarationId, actuals: TypeRange, fixed: boolean) {
        design();
    }
}

export class InterfaceType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;

    constructor(declaration: DeclarationId, actuals: TypeRange) {
        design();
    }
}

export class LibraryType implements ImplicitlyCopyable {
    readonly family: Library;
    readonly actuals: TypeRange;

    constructor(family: Library, actuals: TypeRange) {
        design();
    }
}

export class UnionType implements ImplicitlyCopyable {
    readonly alternatives: TypeRange;

    constructor(alternatives: TypeRange) {
        design();
    }
}

export class RecordType implements ImplicitlyCopyable {
    readonly names: RecordNames;
    readonly fields: TypeRange;

    constructor(names: RecordNames, fields: TypeRange) {
        design();
    }
}

export type Type =
    | Primitive
    | Wildcard
    | SelfType
    | Variable
    | ConstructorType
    | StaticValue
    | StaticCalculation
    | ClassType
    | InterfaceType
    | LibraryType
    | Application
    | Signature
    | UnionType
    | RecordType;

export class ValueContract implements ImplicitlyCopyable {
    readonly base: TypeId;
    readonly sends: boolean;
    readonly shares: boolean;
    readonly once: boolean;

    constructor(base: TypeId, sends: boolean, shares: boolean, once: boolean) {
        design();
    }

    key(): uint32 {
        design();
    }
}

export class Contracts {
    constructor() {
        design();
    }

    any(): boolean {
        design();
    }

    qualify(
        this: mut<Contracts>,
        rows: mut<Arena<TypeRow>>,
        type: TypeId,
        sends: boolean,
        shares: boolean,
        once: boolean,
    ): TypeId {
        design();
    }
}

export class TypeRow implements ImplicitlyCopyable {
    readonly shape: Type;
    readonly open: boolean;
    readonly patterned: boolean;

    readonly contract: ValueContract | null;

    constructor(shape: Type, open: boolean, patterned: boolean, contract: ValueContract | null) {
        design();
    }

    once(): boolean {
        design();
    }

    qualified(capability: ThreadCapability): boolean {
        design();
    }

    kind(): Kind {
        design();
    }
}
