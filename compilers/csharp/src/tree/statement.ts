import type { Type } from "./type.js";
import type { Reference } from "./expression.js";
import type { ImplicitlyCopyable } from "@platform/core";

export class Line implements ImplicitlyCopyable {
    readonly path: string;
    readonly line: uint32;
    readonly column: uint32;
    readonly hidden: boolean;
    constructor(path: string, line: uint32, column: uint32, hidden: boolean) {
        this.path = path;
        this.line = line;
        this.column = column;
        this.hidden = hidden;
    }
}

export class Declare {
    readonly variable: uint32;
    readonly initial: uint32 | null;
    readonly usingValue: boolean;
    materialized: boolean;
    savedOperand: boolean;
    lendInitial: boolean;
    constructor(variable: uint32, initial: uint32 | null, usingValue: boolean) {
        this.variable = variable;
        this.initial = initial;
        this.usingValue = usingValue;
        this.materialized = false;
        this.savedOperand = false;
        this.lendInitial = false;
    }
}

export class Evaluate {
    readonly value: uint32;
    constructor(value: uint32) {
        this.value = value;
    }
}

export class Assign {
    readonly target: uint32;
    readonly value: uint32;
    readonly operator: string;
    constructor(target: uint32, value: uint32, operator: string) {
        this.target = target;
        this.value = value;
        this.operator = operator;
    }
}

export class If {
    readonly condition: uint32;
    readonly yes: uint32;
    readonly no: uint32 | null;
    constructor(condition: uint32, yes: uint32, no: uint32 | null) {
        this.condition = condition;
        this.yes = yes;
        this.no = no;
    }
}

export class While {
    readonly condition: uint32;
    readonly body: uint32;
    readonly after: boolean;
    constructor(condition: uint32, body: uint32, after: boolean) {
        this.condition = condition;
        this.body = body;
        this.after = after;
    }
}

export class For {
    readonly initial: uint32 | null;
    readonly condition: uint32 | null;
    readonly advance: uint32 | null;
    readonly body: uint32;
    constructor(initial: uint32 | null, condition: uint32 | null, advance: uint32 | null, body: uint32) {
        this.initial = initial;
        this.condition = condition;
        this.advance = advance;
        this.body = body;
    }
}

export class ForEach {
    readonly variable: uint32;
    readonly collection: uint32;
    readonly body: uint32;
    readonly asynchronous: boolean;
    // The item is a place of the collection.
    byRef: boolean;
    constructor(variable: uint32, collection: uint32, body: uint32, asynchronous: boolean) {
        this.byRef = false;
        this.variable = variable;
        this.collection = collection;
        this.body = body;
        this.asynchronous = asynchronous;
    }
}

export class Case {
    readonly values: uint32[];
    readonly body: uint32;
    readonly otherwise: boolean;
    readonly guard: uint32 | null;
    constructor(values: owned<uint32[]>, body: uint32, otherwise: boolean, guard: uint32 | null) {
        this.values = move(values);
        this.body = body;
        this.otherwise = otherwise;
        this.guard = guard;
    }
}

export class Switch {
    readonly subject: uint32;
    readonly arms: Case[];
    constructor(subject: uint32, arms: owned<Case[]>) {
        this.subject = subject;
        this.arms = move(arms);
    }
}

export class Reader {
    readonly method: string;
    readonly cursor: string;
    readonly more: string;
    readonly selector: uint32;
    readonly continuation: uint32;
    constructor(method: string, cursor: string, more: string, selector: uint32, continuation: uint32) {
        this.method = method;
        this.cursor = cursor;
        this.more = more;
        this.selector = selector;
        this.continuation = continuation;
    }
}

export class Try {
    residual: uint32 | null;
    closing: uint32 | null;
    delayed: string;
    reader: Reader | null;
    readonly body: uint32;
    readonly fault: uint32 | null;
    readonly handler: uint32 | null;
    readonly finalizer: uint32 | null;
    constructor(body: uint32, fault: uint32 | null, handler: uint32 | null, finalizer: uint32 | null) {
        this.body = body;
        this.fault = fault;
        this.handler = handler;
        this.residual = null;
        this.closing = null;
        this.delayed = "";
        this.reader = null;
        this.finalizer = finalizer;
    }
}

export class Return {
    readonly value: uint32 | null;
    readonly byRef: boolean;
    constructor(value: uint32 | null, byRef: boolean) {
        this.value = value;
        this.byRef = byRef;
    }
}

export class Raise {
    located: boolean;
    readonly failure: uint32 | null;
    constructor(failure: uint32 | null) {
        this.located = false;
        this.failure = failure;
    }
}

export class Break {
    readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
}

export class Continue {
    readonly target: uint32 | null;
    constructor(target: uint32 | null) {
        this.target = target;
    }
}

export class Label {
    readonly number: uint32;
    constructor(number: uint32) {
        this.number = number;
    }
}

export class Goto {
    readonly target: uint32;
    constructor(target: uint32) {
        this.target = target;
    }
}

export class Yield {
    readonly value: uint32 | null;
    constructor(value: uint32 | null) {
        this.value = value;
    }
}

export class LocalFunction {
    readonly method: uint32;
    constructor(method: uint32) {
        this.method = method;
    }
}

export class BlockStatement {
    readonly block: uint32;
    constructor(block: uint32) {
        this.block = block;
    }
}

export class ReleaseValue {
    storedReceiver: Type | null;
    caller: boolean;
    // The list whose elements end with it.
    list: Type | null;
    block: boolean;
    retire: uint32 | null;
    // The type and the policy of the value in a cell, or the type of the place, where the parameters of a declaration write them.
    retireWith: string;
    slot: Type | null;
    // The type parameter that forwards to the cleanup of each application.
    forwarded: string;
    // The pending action of a part that contains itself, as the parameters write it.
    action: string;
    policy: uint32 | null;
    group: uint32 | null;
    push: boolean;
    binding: boolean;
    collect: boolean;
    readonly place: Reference;
    readonly hook: uint32 | null;
    readonly endMethod: string;
    constructor(place: owned<Reference>, hook: uint32 | null, endMethod: string) {
        this.place = move(place);
        this.block = false;
        this.retire = null;
        this.retireWith = "";
        this.action = "";
        this.forwarded = "";
        this.slot = null;
        this.caller = false;
        this.list = null;
        this.policy = null;
        this.group = null;
        this.binding = false;
        this.push = false;
        this.collect = false;
        this.storedReceiver = null;
        this.hook = hook;
        this.endMethod = endMethod;
    }
}

export type Statement =
    | ReleaseValue
    | Declare
    | Evaluate
    | Assign
    | If
    | While
    | For
    | ForEach
    | Switch
    | Try
    | Return
    | Raise
    | Break
    | Continue
    | Label
    | Goto
    | Yield
    | LocalFunction
    | BlockStatement;
