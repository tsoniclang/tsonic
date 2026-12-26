import type { ImplicitlyCopyable } from "@platform/core";
import { type Expression, type Operand, Reference } from "./expression.js";

export class Line implements ImplicitlyCopyable {
    readonly path: string;
    readonly line: uint32;
    constructor(path: string, line: uint32) {
        this.path = path;
        this.line = line;
    }
}

export class Assign {
    readonly target: Reference | null;
    readonly value: Expression;
    constructor(slot: owned<Reference | uint32 | null>, value: owned<Expression>) {
        this.target = is<uint32>(slot) ? new Reference(slot) : move(slot);
        this.value = move(value);
    }
}

export class Return implements ImplicitlyCopyable {
    readonly slot: uint32 | null;
    constructor(slot: uint32 | null) { this.slot = slot; }
}

export class If {
    readonly test: Operand;
    constructor(test: owned<Operand>) { this.test = move(test); }
}

export class Else implements ImplicitlyCopyable {
    constructor() {}
}

export class End implements ImplicitlyCopyable {
    constructor() {}
}

export class Label implements ImplicitlyCopyable {
    readonly number: uint32;
    readonly part: string;
    constructor(number: uint32, part: string) {
        this.number = number;
        this.part = part;
    }
}

export class Jump implements ImplicitlyCopyable {
    readonly target: Label;
    constructor(target: Label) { this.target = target; }
}

export type Statement = Line | Assign | Return | If | Else | End | Label | Jump;
