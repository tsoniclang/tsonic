import type { ImplicitlyCopyable } from "@platform/core";
import type { Type } from "./type.js";

export class Reference implements ImplicitlyCopyable {
    readonly slot: uint32;
    constructor(slot: uint32) { this.slot = slot; }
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

export class Binary implements ImplicitlyCopyable {
    readonly left: Operand;
    readonly operator: string;
    readonly right: Operand;
    readonly cast: Type | null;

    constructor(left: Operand, operator: string, right: Operand, cast: Type | null) {
        this.left = left;
        this.operator = operator;
        this.right = right;
        this.cast = cast;
    }
}

export class Negated implements ImplicitlyCopyable {
    readonly value: Operand;
    constructor(value: Operand) { this.value = value; }
}

export class Invoke {
    readonly method: uint32;
    arguments: Operand[];
    constructor(method: uint32) {
        this.method = method;
        this.arguments = [];
    }
}

export type Expression = Operand | Binary | Negated | Invoke;
