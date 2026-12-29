import type { ImplicitlyCopyable } from "@platform/core";
import { type Expression, type Operand, type Literal, Reference } from "./expression.js";

export class Line implements ImplicitlyCopyable {
    readonly path: string;
    readonly line: uint32;
    readonly hidden: boolean;
    readonly column: uint32;
    readonly operation: uint32;
    constructor(path: string, line: uint32, column: uint32, operation: uint32) {
        this.column = column;
        this.operation = operation;
        this.hidden =
            path.isEmpty() ||
            line > 16707565 ||
            path.contains('"') ||
            path.contains("\n") ||
            path.contains("\r") ||
            path.contains("\u0085") ||
            path.contains("\u2028") ||
            path.contains("\u2029");
        this.path = path;
        this.line = line;
    }
}

export class Extend {
    readonly prefix: Reference;
    readonly held: Reference;
    readonly text: boolean;
    readonly flag: uint32 | null;
    readonly direct: boolean;
    constructor(prefix: owned<Reference>, held: owned<Reference>, text: boolean, flag: uint32 | null, direct: boolean) {
        this.prefix = move(prefix);
        this.held = move(held);
        this.text = text;
        this.flag = flag;
        this.direct = direct;
    }
}

export class Assign {
    returning: boolean;
    target: Reference | null;
    value: Expression;
    bind: boolean;
    install: boolean;
    collect: boolean;
    fails: boolean;
    site: uint32 | null;
    constructor(slot: owned<Reference | uint32 | null>, value: owned<Expression>) {
        this.returning = false;
        this.fails = false;
        this.site = null;
        this.target = is<uint32>(slot) ? new Reference(slot) : move(slot);
        this.value = move(value);
        this.bind = false;
        this.install = false;
        this.collect = false;
    }
}

export class Return implements ImplicitlyCopyable {
    readonly slot: uint32 | null;
    constructor(slot: uint32 | null) {
        this.slot = slot;
    }
}

export class Loop {
    counter: Scan | null;
    readonly mark: uint32;
    readonly body: uint32;
    readonly step: uint32;
    readonly after: boolean;
    readonly test: Expression | null;
    constructor(mark: uint32, body: uint32, step: uint32, after: boolean, test: owned<Expression | null>) {
        this.mark = mark;
        this.body = body;
        this.step = step;
        this.counter = null;
        this.after = after;
        this.test = move(test);
    }
}

export class Break implements ImplicitlyCopyable {
    constructor() {}
}
export class Continue implements ImplicitlyCopyable {
    constructor() {}
}

export type Condition = IfFlag | When | IfReleaseFailed | RememberFailure | SelectCase | IfEnded;

export class If {
    predicate: uint32 | null;
    invert: boolean;
    readonly test: Expression | Condition;
    readonly yes: uint32;
    readonly no: uint32 | null;
    constructor(test: owned<Expression | Condition>, yes: uint32, no: uint32 | null) {
        this.predicate = null;
        this.invert = false;
        this.test = move(test);
        this.yes = yes;
        this.no = no;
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
        this.number = number;
        this.part = part;
    }
}

export class Goto implements ImplicitlyCopyable {
    readonly target: Label;
    constructor(target: Label) {
        this.target = target;
    }
}

export class Wait implements ImplicitlyCopyable {
    readonly closed: uint32;
    readonly operation: uint32;
    readonly task: uint32;
    readonly result: uint32 | null;
    readonly install: boolean;
    constructor(operation: uint32, task: uint32, result: uint32 | null, install: boolean, closed: uint32) {
        this.closed = closed;
        this.operation = operation;
        this.task = task;
        this.result = result;
        this.install = install;
    }
}

export class Background implements ImplicitlyCopyable {
    readonly task: uint32;
    constructor(task: uint32) {
        this.task = task;
    }
}

// A producer parks at its implicit start and after each offered item.
export class Park {
    readonly item: Operand | null;
    readonly relay: boolean;
    readonly closed: uint32;
    constructor(item: owned<Operand | null>, relay: boolean, closed: uint32) {
        this.item = move(item);
        this.relay = relay;
        this.closed = closed;
    }
}

// These are local C# counters. The current item belongs to a different slot.
export class BeginScan implements ImplicitlyCopyable {
    readonly source: uint32;
    readonly bounded: boolean;
    constructor(source: uint32, bounded: boolean) {
        this.source = source;
        this.bounded = bounded;
    }
}

export class Scan implements ImplicitlyCopyable {
    readonly source: uint32;
    readonly result: uint32;
    readonly method: string | null;
    constructor(source: uint32, result: uint32, method: string | null) {
        this.source = source;
        this.result = result;
        this.method = method;
    }
}

// The request and delivery belong to the same checked Advance.
export class Round implements ImplicitlyCopyable {
    readonly loop: uint32;
    readonly maker: uint32;
    readonly result: uint32;
    body: uint32;
    request: uint32;
    delivery: uint32;
    walk: boolean;
    constructor(loop: uint32, maker: uint32, result: uint32) {
        this.loop = loop;
        this.maker = maker;
        this.result = result;
        this.body = 0;
        this.request = 0;
        this.delivery = 0;
        this.walk = false;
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
        this.relay = relay;
        this.walk = false;
        this.cursor = cursor;
        this.closed = null;
        this.result = result;
        this.item = item;
        this.waits = waits;
    }
}

export class IfEnded implements ImplicitlyCopyable {
    readonly waits: boolean;
    readonly result: uint32;
    readonly operation: uint32 | null;
    constructor(result: uint32, operation: uint32 | null, waits: boolean) {
        this.waits = waits;
        this.result = result;
        this.operation = operation;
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
        this.relay = relay;
        this.walk = false;
        this.waits = waits;
        this.cursor = cursor;
        this.result = result;
        this.install = install;
    }
}

export class Case implements ImplicitlyCopyable {
    readonly key: Literal;
    readonly body: uint32;
    constructor(key: Literal, body: uint32) {
        this.key = key;
        this.body = body;
    }
}

export class Switch {
    readonly subject: Operand;
    readonly tag: boolean;
    readonly otherwise: uint32;
    arms: Case[];
    constructor(subject: owned<Operand>, tag: boolean, otherwise: uint32) {
        this.subject = move(subject);
        this.tag = tag;
        this.otherwise = otherwise;
        this.arms = [];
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

// A source catch, an operation failure or a scope cleanup has a separate
// child for the handler. The child never inherits its own protection.
export class Try implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly other: uint32;
    readonly handler: uint32 | null;
    operation: uint32 | null;
    reset: uint32 | null;
    constructor(body: uint32, other: uint32, handler: uint32 | null) {
        this.body = body;
        this.other = other;
        this.handler = handler;
        this.operation = null;
        this.reset = null;
    }
}

export class Raise implements ImplicitlyCopyable {
    readonly slot: uint32;
    constructor(slot: uint32) {
        this.slot = slot;
    }
}

export class Guard implements ImplicitlyCopyable {
    readonly id: uint32;
    readonly body: uint32;
    readonly finalizer: uint32;
    constructor(id: uint32, body: uint32, finalizer: uint32) {
        this.id = id;
        this.body = body;
        this.finalizer = finalizer;
    }
}

export class Passage implements ImplicitlyCopyable {
    readonly guard: uint32;
    readonly edge: uint32;
    constructor(guard: uint32, edge: uint32) {
        this.guard = guard;
        this.edge = edge;
    }
}

export class When implements ImplicitlyCopyable {
    readonly passage: Passage;
    constructor(passage: Passage) {
        this.passage = passage;
    }
}

export class Unreachable implements ImplicitlyCopyable {
    constructor() {}
}

export class Storage {
    readonly body: uint32;
    slots: uint32[];
    constructor(body: uint32) {
        this.body = body;
        this.slots = [];
    }
}

export class SetFlag implements ImplicitlyCopyable {
    readonly flag: uint32;
    readonly value: boolean;
    readonly unless: uint32 | null;
    constructor(flag: uint32, value: boolean, unless: uint32 | null) {
        this.flag = flag;
        this.value = value;
        this.unless = unless;
    }
}

export class IfFlag implements ImplicitlyCopyable {
    readonly flag: uint32;
    constructor(flag: uint32) {
        this.flag = flag;
    }
}

export class SelectCase implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly number: uint32;
    readonly test: boolean;

    constructor(scope: uint32, number: uint32, test: boolean) {
        this.scope = scope;
        this.number = number;
        this.test = test;
    }
}

export class RememberFailure implements ImplicitlyCopyable {
    constructor() {}
}

export class IfReleaseFailed implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly saved: boolean;
    constructor(start: uint32, saved: boolean) {
        this.start = start;
        this.saved = saved;
    }
}

export class Propagate implements ImplicitlyCopyable {
    readonly start: uint32;
    constructor(start: uint32) {
        this.start = start;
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
        this.place = move(place);
        this.block = false;
        this.retire = null;
        this.caller = false;
        this.element = null;
        this.policy = null;
        this.group = null;
        this.binding = false;
        this.push = false;
        this.collect = false;
        this.hook = hook;
        this.free = free;
    }
}

export class BindWaiting implements ImplicitlyCopyable {
    readonly passage: Passage;
    constructor(passage: Passage) {
        this.passage = passage;
    }
}
