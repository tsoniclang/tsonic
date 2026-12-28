import type { ImplicitlyCopyable } from "@platform/core";
import { type Literal, type ArmTest, type Expression, type Operand, Reference } from "./expression.js";

export class Line implements ImplicitlyCopyable {
    readonly path: string;
    readonly line: uint32;
    readonly hidden: boolean;
    readonly column: uint32;
    readonly operation: uint32;
    constructor(path: string, line: uint32, column: uint32, operation: uint32) {
        this.column = column;
        this.operation = operation;
        this.hidden = path.isEmpty || line > 16707565 || path.contains('"') || path.contains("\n") || path.contains("\r")
            || path.contains("\u0085") || path.contains("\u2028") || path.contains("\u2029");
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
    target: Reference | null;
    value: Expression;
    bind: boolean;
    install: boolean;
    collect: boolean;
    site: uint32 | null;
    constructor(slot: owned<Reference | uint32 | null>, value: owned<Expression>) {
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
    constructor(slot: uint32 | null) { this.slot = slot; }
}

export class Skip implements ImplicitlyCopyable { constructor() {} }

export class Switch implements ImplicitlyCopyable {
    readonly subject: uint32;
    constructor(subject: uint32) { this.subject = subject; }
}

export class Case implements ImplicitlyCopyable {
    readonly value: Literal | null;
    constructor(value: Literal | null) { this.value = value; }
}

export class Repeat {
    readonly after: boolean;
    readonly test: Expression | null;
    constructor(after: boolean, test: owned<Expression | null>) {
        this.after = after;
        this.test = move(test);
    }
}

export class If {
    operation: uint32 | null;
    test: Operand | ArmTest;
    constructor(test: owned<Operand | ArmTest>) { this.operation = null; this.test = move(test); }
}

export class Else implements ImplicitlyCopyable {
    constructor() {}
}

export class End implements ImplicitlyCopyable {
    handler: boolean;
    constructor() { this.handler = false; }
}

export class Jump implements ImplicitlyCopyable {
    readonly suffix: string;
    constructor(suffix: string) { this.suffix = suffix; }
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
    round: boolean;
    constructor(target: Label) { this.target = target; this.round = false; }
}

export class Wait implements ImplicitlyCopyable {
    readonly operation: uint32;
    readonly task: uint32;
    readonly result: uint32 | null;
    readonly install: boolean;
    constructor(operation: uint32, task: uint32, result: uint32 | null, install: boolean) {
        this.operation = operation;
        this.task = task;
        this.result = result;
        this.install = install;
    }
}

export class OnClose implements ImplicitlyCopyable {
    constructor() {}
}

export class Background implements ImplicitlyCopyable {
    readonly task: uint32;
    constructor(task: uint32) { this.task = task; }
}

// A producer parks at its implicit start and after each offered item.
export class Park {
    readonly item: Operand | null;
    readonly relay: boolean;
    constructor(item: owned<Operand | null>, relay: boolean) { this.item = move(item); this.relay = relay; }
}

export class EndPark implements ImplicitlyCopyable {
    readonly start: boolean;
    constructor(start: boolean) { this.start = start; }
}

// These are local C# counters. The current item belongs to a different slot.
export class BeginScan implements ImplicitlyCopyable {
    readonly source: uint32;
    readonly bounded: boolean;
    constructor(source: uint32, bounded: boolean) { this.source = source; this.bounded = bounded; }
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

// The local function starts after the Advance guard. Keep distances
// from here so removing an empty outer storage block changes no index.
export class Round implements ImplicitlyCopyable {
    readonly loop: uint32;
    readonly maker: uint32;
    readonly result: uint32;
    request: uint32;
    delivery: uint32;
    walk: boolean;
    constructor(loop: uint32, maker: uint32, result: uint32) {
        this.loop = loop;
        this.maker = maker;
        this.result = result;
        this.request = 0;
        this.delivery = 0;
        this.walk = false;
    }
}

export class RequestItem implements ImplicitlyCopyable {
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
        this.result = result;
        this.item = item;
        this.waits = waits;
    }
}

export class IfEnded implements ImplicitlyCopyable {
    readonly waits: boolean;
    readonly result: uint32;
    readonly operation: uint32 | null;
    constructor(result: uint32, operation: uint32 | null, waits: boolean) { this.waits = waits; this.result = result; this.operation = operation; }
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

export type Statement = Switch | Case | Skip | Repeat | Round | Extend | BeginScan | Scan | Park | EndPark | RequestItem | IfEnded | ReceiveItem | Wait | OnClose | Background | Propagate | BindWaiting | SetFlag | IfFlag | SelectCase | Cleanup | EndCondition | RememberFailure | IfReleaseFailed | ReleaseValue | Storage | StorageEnd | Try | Catch | Guard | Passage | Finalize | Resume | When | Raise | Unreachable | Line | Assign | Return | If | Else | End | Label | Goto;

export class Try implements ImplicitlyCopyable {
    operation: uint32 | null;
    reset: uint32 | null;
    readonly handler: uint32 | null;
    constructor(handler: uint32 | null) { this.handler = handler; this.operation = null; this.reset = null; }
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
    constructor(flag: uint32) { this.flag = flag; }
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

export class Cleanup implements ImplicitlyCopyable {
    readonly operation: uint32 | null;
    constructor(operation: uint32 | null) { this.operation = operation; }
}

export class RememberFailure implements ImplicitlyCopyable { constructor() {} }

export class IfReleaseFailed implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly saved: boolean;
    constructor(start: uint32, saved: boolean) {
        this.start = start;
        this.saved = saved;
    }
}

export class EndCondition implements ImplicitlyCopyable {
    readonly suspension: boolean;
    constructor(suspension: boolean) { this.suspension = suspension; }
}

export class Propagate implements ImplicitlyCopyable {
    readonly start: uint32;
    constructor(start: uint32) { this.start = start; }
}

export class ReleaseValue {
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
    constructor(passage: Passage) { this.passage = passage; }
}

export function closesBlock(item: Statement): boolean {
    if (is<Repeat>(item)) return item.after;
    if (is<Case>(item)) return item.value === null;
    if (is<Goto>(item) && item.round && item.target.part.suffix === loopTest.suffix) return true;
    return is<OnClose>(item) || is<Cleanup>(item) || is<StorageEnd>(item) || is<End>(item) || is<Else>(item) || is<Catch>(item) || is<Finalize>(item);
}

export function opensBlock(item: Statement): boolean {
    if (is<Repeat>(item)) return !item.after;
    if (is<Switch | Case>(item)) return true;
    if (is<Round>(item) && item.walk) return true;
    return is<Wait>(item) || is<RememberFailure | IfReleaseFailed>(item) || is<IfEnded>(item) || (is<RequestItem>(item) && item.waits) || is<OnClose>(item) || is<Cleanup>(item) || is<IfFlag>(item) || (is<SelectCase>(item) && item.test) || is<Storage>(item) || is<StorageEnd>(item) || is<If>(item) || is<Else>(item) || is<Try>(item) || is<Catch>(item) || is<Guard>(item) || is<When>(item);
}
