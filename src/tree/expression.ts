import type { ImplicitlyCopyable } from "@platform/core";
import type { NumericMethod } from "./operator.js";
import type { Type } from "./type.js";

export class Member implements ImplicitlyCopyable {
    product: uint32 | null;
    inline: boolean;
    readonly name: string;
    readonly position: uint32 | null;
    armType: Type | null;
    payload: uint32 | null;
    index: uint32 | null;
    constructor(name: string, position: uint32 | null) {
        this.product = null;
        this.inline = false;
        this.armType = null;
        this.payload = null;
        this.index = null;
        this.name = name;
        this.position = position;
    }
}

export class Reference {
    descriptor: boolean;
    lend: boolean;
    scalarArm: boolean;
    arm: uint32 | null;
    materialize: uint32 | null;
    constant: boolean;
    readonly slot: uint32;
    fields: Member[];
    borrowed: boolean;
    address: boolean;
    take: boolean;
    retain: boolean;
    constructor(slot: uint32) { this.descriptor = false; this.scalarArm = false; this.arm = null; this.lend = false; this.materialize = null; this.constant = false; this.slot = slot; this.fields = []; this.borrowed = false;
        this.address = false; this.take = false; this.retain = false; }
}

export class Literal implements ImplicitlyCopyable {
    digits: string;
    readonly type: Type;
    readonly high: uint32;
    readonly low: uint32;

    constructor(type: Type, high: uint32, low: uint32) {
        this.type = type;
        this.digits = "";
        this.high = high;
        this.low = low;
    }
}

export type Operand = PatternLiteral | TextLiteral | Reference | Literal | Aggregate;

export class Binary {
    left: Operand;
    readonly operator: string;
    right: Operand;
    readonly cast: Type | null;
    pointerIdentity: boolean;
    floating: boolean;
    text: boolean;
    position: boolean;
    exact: boolean;

    constructor(left: owned<Operand>, operator: string, right: owned<Operand>, cast: Type | null) {
        this.left = move(left);
        this.operator = operator;
        this.right = move(right);
        this.cast = cast;
        this.exact = false;
        this.position = false;
        this.pointerIdentity = false;
        this.floating = false;
        this.text = false;
    }
}

export class Negated {
    value: Operand;
    constructor(value: owned<Operand>) { this.value = move(value); }
}

export class View implements ImplicitlyCopyable {
    local: uint32 | null;
    readonly armIndex: uint32;
    readonly source: uint32;
    readonly own: boolean;
    readonly type: Type;
    readonly concrete: uint32;
    constructor(armIndex: uint32, source: uint32, own: boolean, type: Type, concrete: uint32) {
        this.type = type;
        this.local = null;
        this.concrete = concrete;
        this.armIndex = armIndex;
        this.source = source;
        this.own = own;
    }
}

export class Invoke {
    operation: uint32 | null;
    slot: uint32 | null;
    native: boolean;
    direct: boolean;
    callee: Operand | null;
    method: uint32;
    arguments: Operand[];
    modes: string[];
    address: boolean;
    constructor(method: uint32) {
        this.operation = null;
        this.slot = null;
        this.native = false;
        this.direct = true;
        this.callee = null;
        this.method = method;
        this.arguments = [];
        this.modes = [];
        this.address = false;
    }
}

export class DefaultValue implements ImplicitlyCopyable {
    constructor() {}
}

export class Allocate implements ImplicitlyCopyable {
    readonly type: Type;
    constructor(type: Type) {
        this.type = type;
    }
}

export type Expression = View | Environment | CreateHandle | AtomicAccess | MemberCall | TextCall | OptionalElement | CollectionCall | Widening | ArmTest | Allocate | NumericCall | Cast | DefaultValue | Operand | Binary | Negated | Invoke;

export class NumericCall {
    readonly method: NumericMethod;
    readonly type: Type;
    readonly left: Operand;
    readonly right: Operand;

    constructor(method: NumericMethod, type: Type, left: owned<Operand>, right: owned<Operand>) {
        this.method = method;
        this.type = type;
        this.left = move(left);
        this.right = move(right);
    }
}

export class Cast {
    readonly type: Type;
    readonly symbol: string;
    value: Operand;
    readonly exact: boolean;
    readonly truncating: boolean;
    via: string;

    constructor(type: Type, symbol: string, value: owned<Operand>, exact: boolean, truncating: boolean) {
        this.type = type;
        this.symbol = symbol;
        this.value = move(value);
        this.exact = exact;
        this.truncating = truncating;
        this.via = "";
    }
}

export class Aggregate {
    fill: boolean;
    extent: uint32 | null;
    indices: uint32[];
    readonly type: Type;
    armIndex: uint32 | null;
    items: Operand[];
    constructor(type: Type) {
        this.type = type;
        this.indices = [];
        this.fill = false;
        this.extent = null;
        this.armIndex = null;
        this.items = [];
    }
}

export class ArmTest {
    readonly source: Operand;
    tags: uint32[];
    constructor(source: owned<Operand>) {
        this.source = move(source);
        this.tags = [];
    }
}

export class Widening {
    readonly source: Operand;
    readonly destination: Type | null;
    tags: uint32[];
    constructor(source: owned<Operand>, destination: Type | null) {
        this.source = move(source);
        this.destination = destination;
        this.tags = [];
    }
}

export class CollectionCall {
    view: string;
    readonly slot: uint32 | null;
    readonly owner: string;
    readonly method: string;
    arguments: Operand[];
    constructor(slot: uint32 | null, owner: string, method: string) {
        this.view = "";
        this.slot = slot;
        this.owner = owner;
        this.method = method;
        this.arguments = [];
    }
}

// A Pop removes one item only on the present branch. A named element reads its position.
export class OptionalElement {
    tags: uint32[];
    readonly source: uint32;
    readonly index: uint32 | null;
    readonly type: Type;
    readonly armIndex: uint32;
    constructor(source: uint32, index: uint32 | null, type: Type, armIndex: uint32) {
        this.source = source;
        this.tags = [];
        this.index = index;
        this.type = type;
        this.armIndex = armIndex;
    }
}

export class TextLiteral implements ImplicitlyCopyable {
    readonly id: uint32;
    readonly value: string;
    constructor(id: uint32, value: string) {
        this.id = id;
        this.value = value;
    }
}

export class PatternLiteral implements ImplicitlyCopyable {
    readonly id: uint32;
    readonly value: string;
    readonly fold: boolean;
    readonly lines: boolean;
    readonly dot: boolean;

    constructor(id: uint32, value: string, fold: boolean, lines: boolean, dot: boolean) {
        this.id = id;
        this.value = value;
        this.fold = fold;
        this.lines = lines;
        this.dot = dot;
    }
}

export class TextCall {
    integerAt: uint32 | null;
    byRef: boolean;
    owner: string;
    callback: uint32 | null;
    brain: boolean[];
    optional: Type | null;
    readonly method: string;
    arguments: Operand[];
    constructor(method: string) {
        this.integerAt = null;
        this.byRef = false;
        this.owner = "global::Tsonic.Runtime.Text";
        this.callback = null;
        this.brain = [];
        this.optional = null;
        this.method = method;
        this.arguments = [];
    }
}

// A load has no replacement. A conditional exchange also has a comparand.
export class AtomicAccess {
    readonly action: string;
    readonly receiver: Reference;
    readonly type: Type;
    expected: Operand | null;
    desired: Operand | null;

    constructor(receiver: owned<Reference>, type: Type, action: string) {
        this.receiver = move(receiver);
        this.type = type;
        this.action = action;
        this.expected = null;
        this.desired = null;
    }
}

export class MemberCall {
    readonly receiver: Reference;
    tags: uint32[];
    readonly method: string;
    arguments: Operand[];
    optional: Type | null;
    constructor(receiver: owned<Reference>, method: string) {
        this.receiver = move(receiver);
        this.tags = [];
        this.method = method;
        this.arguments = [];
        this.optional = null;
    }
}

export class CreateHandle {
    readonly type: Type;
    readonly value: Operand;
    constructor(type: Type, value: owned<Operand>) {
        this.type = type;
        this.value = move(value);
    }
}

export class CaptureValue implements ImplicitlyCopyable {
    readonly source: uint32;
    readonly loan: boolean;
    readonly take: boolean;
    constructor(source: uint32, loan: boolean, take: boolean) {
        this.source = source;
        this.loan = loan;
        this.take = take;
    }
}

export class Environment {
    stack: boolean;
    releases: boolean;
    readonly method: uint32;
    readonly local: uint32 | null;
    captures: CaptureValue[];
    constructor(method: uint32, local: uint32 | null) {
        this.method = method;
        this.local = local;
        this.stack = false;
        this.releases = false;
        this.captures = [];
    }
}

export function fieldMember(product: uint32, index: uint32): Member {
    let part = new Member("f", index);
    part.product = product;
    return part;
}
