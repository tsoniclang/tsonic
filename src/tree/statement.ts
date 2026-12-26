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
    bind: boolean;
    install: boolean;
    constructor(slot: owned<Reference | uint32 | null>, value: owned<Expression>) {
        this.target = is<uint32>(slot) ? new Reference(slot) : move(slot);
        this.value = move(value);
        this.bind = false;
        this.install = false;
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

export type Statement = Storage | StorageEnd | Try | Catch | Guard | Passage | Finalize | Resume | When | Raise | Unreachable | Line | Assign | Return | If | Else | End | Label | Jump;

export class Try implements ImplicitlyCopyable {
    constructor() {}
}

export class Catch implements ImplicitlyCopyable {
    readonly slot: uint32;
    constructor(slot: uint32) { this.slot = slot; }
}

export class Raise implements ImplicitlyCopyable {
    readonly slot: uint32;
    constructor(slot: uint32) { this.slot = slot; }
}

export class Guard implements ImplicitlyCopyable {
    readonly id: uint32;
    constructor(id: uint32) { this.id = id; }
}

export class Passage implements ImplicitlyCopyable {
    readonly guard: uint32;
    readonly edge: uint32;
    constructor(guard: uint32, edge: uint32) {
        this.guard = guard;
        this.edge = edge;
    }
}

export class Finalize implements ImplicitlyCopyable {
    readonly id: uint32;
    constructor(id: uint32) { this.id = id; }
}

export class Resume implements ImplicitlyCopyable {
    readonly id: uint32;
    constructor(id: uint32) { this.id = id; }
}

export class When implements ImplicitlyCopyable {
    readonly passage: Passage;
    constructor(passage: Passage) { this.passage = passage; }
}

export class Unreachable implements ImplicitlyCopyable {
    constructor() {}
}

export class Storage implements ImplicitlyCopyable {
    constructor() {}
}

export class StorageEnd {
    slots: uint32[];
    constructor() { this.slots = []; }
}
