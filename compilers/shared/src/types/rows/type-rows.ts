import type { Arena } from "../../base/identity/arena.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Library, ThreadCapability } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import { is, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, type List } from "../../platform/list.js";
import {
    Kind,
    kindApplication,
    kindCallable,
    kindInterface,
    kindNominal,
    kindSelf,
    kindStaticValue,
    kindRecord,
    kindTypeConstructor,
    kindUnion,
    kindVariable,
    kindWildcard,
} from "../domains/domains.js";
import { mutableMode, readMode, type ResultBindingId, type ResultMode, valueMode } from "./origins.js";
import type { RecordNames } from "../domains/steps.js";

export type TypeId = Id<TypeRow>;
export type TypeList = IdList<TypeRow>;

export function sameTypeId(left: TypeId | null, right: TypeId | null): boolean {
    return left === null ? right === null : right !== null && left.same(right);
}

export class PassingMode implements ImplicitlyCopyable {
    private readonly access: ResultMode;

    constructor(access: ResultMode) {
        this.access = access;
    }
    read(): boolean {
        return this.access.read();
    }
    mutable(): boolean {
        return this.access.mutable();
    }
    owned(): boolean {
        return this.access.value();
    }
    same(other: PassingMode): boolean {
        return this.access.same(other.access);
    }
    local(): ResultMode {
        return this.access;
    }
}

export const readPassing = new PassingMode(readMode);
export const mutablePassing = new PassingMode(mutableMode);
export const ownedPassing = new PassingMode(valueMode);

export class ParameterList {
    private inputs: TypeList;
    private modes: List<PassingMode>;

    constructor() {
        this.inputs = new IdList<TypeRow>();
        this.modes = createList<PassingMode>();
    }

    clear(this: mut<ParameterList>): void {
        this.inputs.clear();
        this.modes = createList<PassingMode>();
    }

    append(this: mut<ParameterList>, type: TypeId, access: PassingMode): void {
        this.inputs.append(type);
        appendRow(this.modes, access);
    }

    types(): borrow<TypeList> {
        return this.inputs;
    }
    access(position: uint32): PassingMode {
        return rowAt(this.modes, position);
    }
}

export class Partition implements ImplicitlyCopyable {
    readonly matched: TypeId;
    readonly remaining: TypeId;

    constructor(matched: TypeId, remaining: TypeId) {
        this.matched = matched;
        this.remaining = remaining;
    }
}

// An interned nonempty sequence of trees or forwarded inputs.
export class Quotes implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    readonly firstSite: uint32;
    constructor(first: uint32, count: uint32, firstSite: uint32) {
        this.firstSite = firstSite;
        this.first = first;
        this.count = count;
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
        this.type = type;
        this.access = access;
    }
}

export class Passing implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly hasMutable: boolean;
    readonly hasOwned: boolean;

    constructor(start: uint32, hasMutable: boolean, hasOwned: boolean) {
        this.start = start;
        this.hasMutable = hasMutable;
        this.hasOwned = hasOwned;
    }
}

export class Signature implements ImplicitlyCopyable {
    readonly inputs: TypeRange;
    readonly passing: Passing;
    readonly result: TypeId;
    readonly binding: ResultBindingId;

    constructor(inputs: TypeRange, passing: Passing, result: TypeId, binding: ResultBindingId) {
        this.inputs = inputs;
        this.passing = passing;
        this.result = result;
        this.binding = binding;
    }
}

export class Primitive implements ImplicitlyCopyable {
    readonly domain: Kind;

    constructor(domain: Kind) {
        this.domain = domain;
    }
}

export class Wildcard implements ImplicitlyCopyable {}

export class SelfType implements ImplicitlyCopyable {
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        this.owner = owner;
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly position: uint32;
    // Whether it is what a call has not found yet. In the body of its declaration the parameter itself is a known type.
    readonly asked: boolean;

    constructor(declaration: DeclarationId, position: uint32, asked: boolean) {
        this.declaration = declaration;
        this.position = position;
        this.asked = asked;
    }
}

export class ConstructorType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly arity: uint32;
    readonly template: TypeId;

    constructor(declaration: DeclarationId, arity: uint32, template: TypeId) {
        this.declaration = declaration;
        this.arity = arity;
        this.template = template;
    }
}

export class Application implements ImplicitlyCopyable {
    readonly head: TypeId;
    readonly actuals: TypeRange;

    constructor(head: TypeId, actuals: TypeRange) {
        this.head = head;
        this.actuals = actuals;
    }
}

// A value by identity in the open body. Body substitutions number these slots separately from public parameters.
export class StaticCalculation implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly site: uint32;
    readonly domain: TypeId;
    readonly slot: uint32;
    readonly parameter: Variable | null;

    constructor(declaration: DeclarationId, site: uint32, domain: TypeId, slot: uint32, parameter: Variable | null) {
        this.parameter = parameter;
        this.declaration = declaration;
        this.site = site;
        this.domain = domain;
        this.slot = slot;
    }
}

export class StaticValue implements ImplicitlyCopyable {
    readonly domain: TypeId;
    readonly bits: NumericBits;

    constructor(domain: TypeId, bits: NumericBits) {
        this.domain = domain;
        this.bits = bits;
    }
}

export class ClassType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;
    readonly fixed: boolean;

    constructor(declaration: DeclarationId, actuals: TypeRange, fixed: boolean) {
        this.declaration = declaration;
        this.actuals = actuals;
        this.fixed = fixed;
    }
}

export class InterfaceType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;

    constructor(declaration: DeclarationId, actuals: TypeRange) {
        this.declaration = declaration;
        this.actuals = actuals;
    }
}

export class LibraryType implements ImplicitlyCopyable {
    readonly family: Library;
    readonly actuals: TypeRange;

    constructor(family: Library, actuals: TypeRange) {
        this.family = family;
        this.actuals = actuals;
    }
}

export class UnionType implements ImplicitlyCopyable {
    readonly alternatives: TypeRange;

    constructor(alternatives: TypeRange) {
        this.alternatives = alternatives;
    }
}

// The types of the fields stand in the order of the names.
export class RecordType implements ImplicitlyCopyable {
    readonly names: RecordNames;
    readonly fields: TypeRange;

    constructor(names: RecordNames, fields: TypeRange) {
        this.names = names;
        this.fields = fields;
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

// The same callable or interface with an explicit set of guarantees.
export class ValueContract implements ImplicitlyCopyable {
    readonly base: TypeId;
    readonly sends: boolean;
    readonly shares: boolean;
    readonly once: boolean;

    constructor(base: TypeId, sends: boolean, shares: boolean, once: boolean) {
        this.base = base;
        this.sends = sends;
        this.shares = shares;
        this.once = once;
    }

    key(): uint32 {
        const send: uint32 = this.sends ? 1 : 0;
        const share: uint32 = this.shares ? 2 : 0;
        const consuming: uint32 = this.once ? 4 : 0;
        return send + share + consuming;
    }
}

export class Contracts {
    private entries: PairIndex;

    constructor() {
        this.entries = new PairIndex();
    }

    any(): boolean {
        return this.entries.count() !== 0;
    }

    qualify(
        this: mut<Contracts>,
        rows: mut<Arena<TypeRow>>,
        type: TypeId,
        sends: boolean,
        shares: boolean,
        once: boolean,
    ): TypeId {
        const previous = rows.at(type).contract;
        const base = previous === null ? type : previous.base;
        const contract = new ValueContract(
            base,
            sends || (previous !== null && previous.sends),
            shares || (previous !== null && previous.shares),
            once || (previous !== null && previous.once),
        );
        if (contract.key() === 0) {
            return base;
        }
        const known = this.entries.insert(base.position, contract.key(), rows.count());
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        const row: TypeRow = rows.at(base);
        return rows.add(new TypeRow(row.shape, row.open, row.patterned, contract));
    }
}

// The union owns its payload. Open variables and wildcard patterns are independent facts.
export class TypeRow implements ImplicitlyCopyable {
    readonly shape: Type;
    readonly open: boolean;
    readonly patterned: boolean;

    readonly contract: ValueContract | null;

    constructor(shape: Type, open: boolean, patterned: boolean, contract: ValueContract | null) {
        this.contract = contract;
        this.shape = shape;
        this.open = open;
        this.patterned = patterned;
    }

    once(): boolean {
        return this.contract !== null && this.contract.once;
    }

    qualified(capability: ThreadCapability): boolean {
        const contract = this.contract;
        return contract !== null && (capability.send ? contract.sends : contract.shares);
    }

    kind(): Kind {
        const shape: borrow<Type> = this.shape;
        if (is<Primitive>(shape)) {
            return shape.domain;
        }
        if (is<Wildcard>(shape)) {
            return kindWildcard;
        }
        if (is<SelfType>(shape)) {
            return kindSelf;
        }
        if (is<Variable>(shape)) {
            return kindVariable;
        }
        if (is<ConstructorType>(shape)) {
            return kindTypeConstructor;
        }
        if (is<StaticValue | StaticCalculation>(shape)) {
            return kindStaticValue;
        }
        if (is<ClassType>(shape)) {
            return kindNominal;
        }
        if (is<InterfaceType>(shape)) {
            return kindInterface;
        }
        if (is<LibraryType>(shape)) {
            return new Kind(shape.family);
        }
        if (is<Application>(shape)) {
            return kindApplication;
        }
        if (is<Signature>(shape)) {
            return kindCallable;
        }
        if (is<RecordType>(shape)) {
            return kindRecord;
        }
        return kindUnion;
    }
}
