import type { Kind } from "../model/type-kinds.js";
import { mutableMode, readMode, type ResultBindingId, type ResultMode, valueMode } from "./origins.js";
import type { Scalar } from "./value.js";
import { type DeclarationId, TypeId } from "../model/ids.js";
import { Error, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../platform/core.js";
import { createList, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";

export class TypeList {
    private slots: Uint32Vector;

    constructor() { this.slots = new Uint32Vector(0xffff_ffff); }

    pop(this: mut<TypeList>): TypeId { return new TypeId(this.slots.pop()); }

    clear(this: mut<TypeList>): void { this.slots.clear(); }
    append(this: mut<TypeList>, type: TypeId): void { this.slots.append(type.index()); }
    count(): uint32 { return this.slots.count(); }
    at(position: uint32): TypeId { return new TypeId(this.slots.at(position)); }
}

export class PassingMode implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Invalid input convention");
        this.code = code;
    }

    index(): uint32 { return this.code; }
    read(): boolean { return this.code === 0; }
    mutable(): boolean { return this.code === 1; }
    owned(): boolean { return this.code === 2; }
    same(other: PassingMode): boolean { return this.code === other.code; }
    local(): ResultMode { return this.read() ? readMode : this.mutable() ? mutableMode : valueMode; }
}

export const readPassing = new PassingMode(0);
export const mutablePassing = new PassingMode(1);
export const ownedPassing = new PassingMode(2);

export function decodeMode(code: uint32): PassingMode {
    if (code === readPassing.index()) return readPassing;
    if (code === mutablePassing.index()) return mutablePassing;
    if (code === ownedPassing.index()) return ownedPassing;
    throw new Error("Invalid input convention");
}

export class ParameterList {
    private inputs: TypeList;
    private modes: Uint32Vector;

    constructor() {
        this.inputs = new TypeList();
        this.modes = new Uint32Vector(0xffff_ffff);
    }

    clear(this: mut<ParameterList>): void {
        this.inputs.clear();
        this.modes.clear();
    }

    append(this: mut<ParameterList>, type: TypeId, access: PassingMode): void {
        this.inputs.append(type);
        this.modes.append(access.index());
    }

    types(): borrow<TypeList> { return this.inputs; }

    access(position: uint32): PassingMode {
        return decodeMode(this.modes.at(position));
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

export class Signature {
    readonly inputs: TypeRange;
    readonly accessStart: uint32;
    readonly accessMask: uint32;
    readonly result: TypeId;
    readonly binding: ResultBindingId;

    readonly open: boolean;
    readonly patterned: boolean;

    constructor(inputs: TypeRange, accessStart: uint32, accessMask: uint32, result: TypeId, binding: ResultBindingId, openResult: boolean,
        patternedResult: boolean) {
        this.patterned = inputs.patterned || patternedResult;
        this.open = inputs.open || openResult;
        this.binding = binding;
        this.accessMask = accessMask;
        this.accessStart = accessStart;
        this.inputs = inputs;
        this.result = result;
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly position: uint32;

    constructor(declaration: DeclarationId, position: uint32) {
        this.declaration = declaration;
        this.position = position;
    }
}

export class TypeRow implements ImplicitlyCopyable {
    readonly kind: Kind;
    readonly position: uint32;

    constructor(kind: Kind, position: uint32) {
        this.kind = kind;
        this.position = position;
    }
}

export class Nominal {
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;

    readonly fixed: boolean;

    constructor(declaration: DeclarationId, actuals: TypeRange, fixed: boolean) {
        this.fixed = fixed;
        this.declaration = declaration;
        this.actuals = actuals;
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

export class Application {
    readonly head: TypeId;
    readonly actuals: TypeRange;

    constructor(head: TypeId, actuals: TypeRange) {
        this.head = head;
        this.actuals = actuals;
    }
}

export class StaticValue {
    readonly domain: TypeId;
    readonly value: Scalar;

    constructor(domain: TypeId, value: Scalar) {
        this.domain = domain;
        this.value = value;
    }
}

export const primitiveCount: uint32 = 15;

export class Environment implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly domain: uint32;
    readonly owner: DeclarationId;
    readonly self: TypeId | null;
    readonly start: uint32;
    readonly count: uint32;

    constructor(scope: uint32, domain: uint32, owner: DeclarationId, self: TypeId | null, start: uint32, count: uint32) {
        this.domain = domain;
        this.scope = scope;
        this.owner = owner;
        this.self = self;
        this.start = start;
        this.count = count;
    }
}


export class Environments {
    ordinary: PairIndex;
    claims: PairIndex;
    rows: List<Environment>;

    constructor() {
        this.ordinary = new PairIndex();
        this.claims = new PairIndex();
        this.rows = createList<Environment>();
    }
}
