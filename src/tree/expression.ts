import type { ImplicitlyCopyable } from "@platform/core";
import type { Type } from "./type.js";

export class Reference {
    readonly slot: uint32;
    fields: uint32[];
    constructor(slot: uint32) { this.slot = slot; this.fields = []; }
}

export class Literal implements ImplicitlyCopyable {
    readonly type: Type;
    readonly high: uint32;
    readonly low: uint32;

    constructor(type: Type, high: uint32, low: uint32) {
        this.type = type;
        this.high = high;
        this.low = low;
    }
}

export type Operand = Reference | Literal;

export class Binary {
    readonly left: Operand;
    readonly operator: string;
    readonly right: Operand;
    readonly cast: Type | null;

    constructor(left: owned<Operand>, operator: string, right: owned<Operand>, cast: Type | null) {
        this.left = move(left);
        this.operator = operator;
        this.right = move(right);
        this.cast = cast;
    }
}

export class Negated {
    readonly value: Operand;
    constructor(value: owned<Operand>) { this.value = move(value); }
}

export class Invoke {
    readonly method: uint32;
    arguments: Operand[];
    constructor(method: uint32) {
        this.method = method;
        this.arguments = [];
    }
}

export class DefaultValue implements ImplicitlyCopyable {
    constructor() {}
}

export type Expression = DefaultValue | Operand | Binary | Negated | Invoke;
