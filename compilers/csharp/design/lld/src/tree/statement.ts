import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { type Expression, type Operand, type Literal, Reference } from "./expression.js";

export class Line implements ImplicitlyCopyable {
    readonly path: string;
    readonly line: uint32;
    readonly hidden: boolean;
    readonly column: uint32;
    readonly operation: uint32;
    constructor(path: string, line: uint32, column: uint32, operation: uint32) {
        design();
    }
}

export class Extend {
    readonly prefix: Reference;
    readonly held: Reference;
    readonly text: boolean;
    readonly flag: uint32 | null;
    readonly direct: boolean;
    constructor(prefix: owned<Reference>, held: owned<Reference>, text: boolean, flag: uint32 | null, direct: boolean) {
        design();
    }
}

export class Assign {
    initial: boolean;
    update: boolean;
    argument: uint32 | null;
    returning: boolean;
    target: Reference | null;
    value: Expression;
    bind: boolean;
    install: boolean;
    collect: boolean;
    fails: boolean;
    site: uint32 | null;
    constructor(slot: owned<Reference | uint32 | null>, value: owned<Expression>) {
        design();
    }
}

export class Return implements ImplicitlyCopyable {
    readonly slot: uint32 | null;
    constructor(slot: uint32 | null) {
        design();
    }
}

export class Loop {
    element: uint32 | null;
    counter: Scan | null;
    readonly mark: uint32;
    readonly body: uint32;
    readonly step: uint32;
    readonly after: boolean;
    readonly test: Expression | null;
    constructor(mark: uint32, body: uint32, step: uint32, after: boolean, test: owned<Expression | null>) {
        design();
    }
}

export class Break implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}
export class Continue implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type Condition = IfFlag | When | IfReleaseFailed | RememberFailure | SelectCase | IfEnded;

export class If {
    predicate: uint32 | null;
    invert: boolean;
    readonly test: Expression | Condition;
    readonly yes: uint32;
    readonly no: uint32 | null;
    constructor(test: owned<Expression | Condition>, yes: uint32, no: uint32 | null) {
        design();
    }
}

export class Jump implements ImplicitlyCopyable {
    readonly suffix: string;
    constructor(suffix: string) {
        this.suffix = suffix;
    }
}

export const loopTest = new Jump("test");
export const loopStep = new Jump("step");
export const loopDone = new Jump("done");
export const giveResult = new Jump("give");

export class Label implements ImplicitlyCopyable {
    readonly number: uint32;
    readonly part: Jump;
    constructor(number: uint32, part: Jump) {
        design();
    }
}

export class Goto implements ImplicitlyCopyable {
    readonly target: Label;
    constructor(target: Label) {
        design();
    }
}

export class Wait implements ImplicitlyCopyable {
    readonly closed: uint32;
    readonly operation: uint32;
    readonly task: uint32;
    readonly result: uint32 | null;
    readonly install: boolean;
    constructor(operation: uint32, task: uint32, result: uint32 | null, install: boolean, closed: uint32) {
        design();
    }
}

export class Background implements ImplicitlyCopyable {
    readonly task: uint32;
    constructor(task: uint32) {
        design();
    }
}

export class Park {
    readonly item: Operand | null;
    readonly relay: boolean;
    readonly closed: uint32;
    constructor(item: owned<Operand | null>, relay: boolean, closed: uint32) {
        design();
    }
}

export class BeginScan implements ImplicitlyCopyable {
    readonly source: uint32;
    readonly bounded: boolean;
    constructor(source: uint32, bounded: boolean) {
        design();
    }
}

export class Scan implements ImplicitlyCopyable {
    readonly source: uint32;
    readonly result: uint32;
    readonly method: string | null;
    constructor(source: uint32, result: uint32, method: string | null) {
        design();
    }
}

export class Round implements ImplicitlyCopyable {
    readonly loop: uint32;
    readonly maker: uint32;
    readonly result: uint32;
    body: uint32;
    request: uint32;
    delivery: uint32;
    walk: boolean;
    constructor(loop: uint32, maker: uint32, result: uint32) {
        design();
    }
}

export class RequestItem implements ImplicitlyCopyable {
    closed: uint32 | null;
    readonly cursor: uint32;
    readonly result: uint32;
    readonly item: string;
    readonly waits: boolean;
    readonly relay: boolean;
    walk: boolean;
    constructor(cursor: uint32, result: uint32, item: string, waits: boolean, relay: boolean) {
        design();
    }
}

export class IfEnded implements ImplicitlyCopyable {
    readonly waits: boolean;
    readonly result: uint32;
    readonly operation: uint32 | null;
    constructor(result: uint32, operation: uint32 | null, waits: boolean) {
        design();
    }
}

export class ReceiveItem implements ImplicitlyCopyable {
    readonly cursor: uint32;
    readonly waits: boolean;
    readonly result: uint32;
    readonly install: boolean;
    readonly relay: boolean;
    walk: boolean;
    constructor(cursor: uint32, result: uint32, install: boolean, waits: boolean, relay: boolean) {
        design();
    }
}

export class Case implements ImplicitlyCopyable {
    readonly key: Literal;
    readonly body: uint32;
    constructor(key: Literal, body: uint32) {
        design();
    }
}

export class Switch {
    readonly subject: Operand;
    readonly tag: boolean;
    readonly otherwise: uint32;
    arms: Case[];
    constructor(subject: owned<Operand>, tag: boolean, otherwise: uint32) {
        design();
    }
}

export type Statement =
    | Switch
    | Loop
    | Break
    | Continue
    | Round
    | Extend
    | BeginScan
    | Scan
    | Park
    | RequestItem
    | ReceiveItem
    | Wait
    | Background
    | Propagate
    | BindWaiting
    | SetFlag
    | SelectCase
    | ReleaseValue
    | Storage
    | Try
    | Guard
    | Passage
    | Raise
    | Unreachable
    | Line
    | Assign
    | Return
    | If
    | Label
    | Goto;

export class Try implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly other: uint32;
    readonly handler: uint32 | null;
    operation: uint32 | null;
    reset: uint32 | null;
    constructor(body: uint32, other: uint32, handler: uint32 | null) {
        design();
    }
}

export class Raise implements ImplicitlyCopyable {
    readonly slot: uint32;
    constructor(slot: uint32) {
        design();
    }
}

export class Guard implements ImplicitlyCopyable {
    readonly id: uint32;
    readonly body: uint32;
    readonly finalizer: uint32;
    constructor(id: uint32, body: uint32, finalizer: uint32) {
        design();
    }
}

export class Passage implements ImplicitlyCopyable {
    readonly guard: uint32;
    readonly edge: uint32;
    constructor(guard: uint32, edge: uint32) {
        design();
    }
}

export class When implements ImplicitlyCopyable {
    readonly passage: Passage;
    constructor(passage: Passage) {
        design();
    }
}

export class Unreachable implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class Storage {
    readonly body: uint32;
    slots: uint32[];
    constructor(body: uint32) {
        design();
    }
}

export class SetFlag implements ImplicitlyCopyable {
    readonly flag: uint32;
    readonly value: boolean;
    readonly unless: uint32 | null;
    constructor(flag: uint32, value: boolean, unless: uint32 | null) {
        design();
    }
}

export class IfFlag implements ImplicitlyCopyable {
    readonly flag: uint32;
    constructor(flag: uint32) {
        design();
    }
}

export class SelectCase implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly number: uint32;
    readonly test: boolean;

    constructor(scope: uint32, number: uint32, test: boolean) {
        design();
    }
}

export class RememberFailure implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class IfReleaseFailed implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly saved: boolean;
    constructor(start: uint32, saved: boolean) {
        design();
    }
}

export class Propagate implements ImplicitlyCopyable {
    readonly start: uint32;
    constructor(start: uint32) {
        design();
    }
}

export class ReleaseValue {
    caller: boolean;
    element: uint32 | null;
    block: boolean;
    retire: uint32 | null;
    policy: uint32 | null;
    group: uint32 | null;
    push: boolean;
    binding: boolean;
    collect: boolean;
    readonly place: Reference;
    readonly hook: uint32 | null;
    readonly free: boolean;
    constructor(place: owned<Reference>, hook: uint32 | null, free: boolean) {
        design();
    }
}

export class BindWaiting implements ImplicitlyCopyable {
    readonly passage: Passage;
    constructor(passage: Passage) {
        design();
    }
}
