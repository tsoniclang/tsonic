import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Run } from "./run.js";
import type { Block } from "./block.js";
import type { Element, Expression } from "./expression.js";
import type { Parameter } from "./type.js";
import type { Id } from "@base/identity/id";

export class Declare implements ImplicitlyCopyable {
    readonly variable: Parameter;

    constructor(variable: Parameter) {
        this.variable = variable;
    }
}

export class Assign implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(target: Id<Binding>, value: Id<Expression>) {
        this.target = target;
        this.value = value;
    }
}

export class Evaluate implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        this.value = value;
    }
}

export class Return implements ImplicitlyCopyable {
    readonly success: boolean;
    readonly failure: boolean;
    readonly value: Id<Expression> | null;

    constructor(value: Id<Expression> | null, success: boolean, failure: boolean) {
        this.success = success;
        this.failure = failure;
        this.value = value;
    }
}

export class Branch implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly yes: Block;
    readonly no: Block;

    constructor(test: Id<Expression>, yes: Block, no: Block) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

export class Repeat implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly body: Block;
    readonly step: Block;

    constructor(label: uint32, body: Block, step: Block) {
        this.label = label;
        this.body = body;
        this.step = step;
    }
}

export class Jump implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly target: string;

    constructor(label: uint32, target: string) {
        this.label = label;
        this.target = target;
    }
}

export function exitLoop(label: uint32): Jump {
    return new Jump(label, "break 'outer");
}

export function nextIteration(label: uint32): Jump {
    return new Jump(label, "break 'step");
}

export class Store implements ImplicitlyCopyable {
    readonly place: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(place: Id<Expression>, value: Id<Expression>) {
        this.place = place;
        this.value = value;
    }
}

export class Construction implements ImplicitlyCopyable {
    readonly name: Id<Binding>;
    readonly type: string;
    readonly empty: boolean;

    constructor(name: Id<Binding>, type: string, empty: boolean) {
        this.name = name;
        this.type = type;
        this.empty = empty;
    }
}

export class Initialize implements ImplicitlyCopyable {
    readonly place: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(place: Id<Expression>, value: Id<Expression>) {
        this.place = place;
        this.value = value;
    }
}

export class Destroy implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    readonly native: boolean;

    constructor(value: Id<Expression>, native: boolean) {
        this.native = native;
        this.value = value;
    }
}

export class Handled implements ImplicitlyCopyable {
    readonly error: Id<Binding>;
    readonly body: Block;
    readonly handler: Block;
    readonly completes: boolean;

    constructor(error: Id<Binding>, body: Block, handler: Block, completes: boolean) {
        this.completes = completes;
        this.error = error;
        this.body = body;
        this.handler = handler;
    }
}

export class Guarded implements ImplicitlyCopyable {
    readonly before: Block;
    readonly action: Id<Statement> | null;
    readonly after: Block | null;
    readonly failed: Block;
    readonly fallible: boolean;

    constructor(first: Block, action: Id<Statement> | null, last: Block | null, failed: Block, fallible: boolean) {
        this.fallible = fallible;
        this.before = first;
        this.action = action;
        this.after = last;
        this.failed = failed;
    }
}

export class Storage implements ImplicitlyCopyable {
    readonly variable: Parameter;
    readonly input: boolean;

    constructor(variable: Parameter, input: boolean) {
        this.variable = variable;
        this.input = input;
    }
}

export class Offer implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;

    constructor(value: Id<Expression> | null) { this.value = value; }
}

export class ReadItem implements ImplicitlyCopyable {
    readonly source: Id<Binding>;
    readonly target: Id<Binding>;
    readonly end: Block;
    readonly mode: string;
    readonly fails: boolean;

    constructor(source: Id<Binding>, target: Id<Binding>, end: Block, mode: string, fails: boolean) {
        this.source = source;
        this.target = target;
        this.end = end;
        this.mode = mode;
        this.fails = fails;
    }
}

// Save a failed hook or release without skipping subsequent steps.
export class Attempt implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly hook: boolean;

    constructor(value: Id<Expression>, hook: boolean) {
        this.value = value;
        this.hook = hook;
    }
}

export class Collect implements ImplicitlyCopyable {
    readonly closing: boolean;
    constructor(closing: boolean) { this.closing = closing; }
}

export class OnError implements ImplicitlyCopyable {
    readonly extra: Block;
    readonly target: uint32 | null;
    readonly number: uint32;

    // Null inherits the current catch. Zero escapes, otherwise one plus the catch binding.
    readonly handler: uint32 | null;

    constructor(extra: Block, target: uint32 | null, number: uint32, handler: uint32 | null) {
        this.handler = handler;
        this.extra = extra;
        this.target = target;
        this.number = number;
    }
}

export class Defer implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly method: string;
    constructor(position: uint32, method: string) {
        this.position = position;
        this.method = method;
    }
}

export class CloseRoute implements ImplicitlyCopyable {
    readonly actions: Block;
    readonly target: uint32 | null;
    readonly number: uint32;
    readonly source: uint32 | null;
    readonly conditional: boolean;
    constructor(actions: Block, target: uint32 | null, number: uint32, source: uint32 | null, conditional: boolean) {
        this.actions = actions;
        this.target = target;
        this.number = number;
        this.source = source;
        this.conditional = conditional;
    }
}

export class Selection implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    readonly element: Element;
    readonly site: string;

    constructor(target: Id<Binding>, element: Element, site: string) {
        this.target = target;
        this.element = element;
        this.site = site;
    }
}

export type Statement = Selection | Installed | FilledObject | CloseRoute | Defer | Collect | OnError | Attempt | Offer | ReadItem | Decompose | Pair | Pause | Resume | Finalized | Handled | Storage | Destroy | Guarded | Construction | Initialize | Store | Declare | Assign | Evaluate | Return | Branch | Repeat | Jump;

// A failed call has an error in the match arm. A throw names its
// expression. A continuing failure takes the saved error of the inner try.
export class Pause implements ImplicitlyCopyable {
    readonly target: uint32 | null;
    readonly number: uint32;
    readonly failure: boolean;
    readonly source: uint32 | null;
    readonly thrown: Id<Expression> | null;

    constructor(target: uint32 | null, number: uint32, failure: boolean, source: uint32 | null, thrown: Id<Expression> | null) {
        this.target = target;
        this.number = number;
        this.failure = failure;
        this.source = source;
        this.thrown = thrown;
    }
}

export class Resume implements ImplicitlyCopyable {
    readonly number: uint32;
    readonly body: Block;

    constructor(number: uint32, body: Block) {
        this.number = number;
        this.body = body;
    }
}

export class Finalized implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly body: Block;
    readonly finalizer: Block;
    readonly routes: Block;
    readonly completes: boolean;

    constructor(label: uint32, body: Block, finalizer: Block, routes: Block, completes: boolean) {
        this.label = label;
        this.body = body;
        this.finalizer = finalizer;
        this.routes = routes;
        this.completes = completes;
    }
}

// Destructuring assignment evaluates the call once before filling either place.
export class Pair implements ImplicitlyCopyable {
    readonly first: Id<Binding>;
    readonly second: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(first: Id<Binding>, second: Id<Binding>, value: Id<Expression>) {
        this.first = first;
        this.second = second;
        this.value = value;
    }
}

export class Destination implements ImplicitlyCopyable {
    readonly field: string;
    readonly position: uint32;
    readonly target: Id<Binding>;
    readonly next: Id<Expression> | null;
    constructor(position: uint32, target: Id<Binding>, next: Id<Expression> | null, field: string) {
        this.field = field;
        this.next = next;
        this.position = position;
        this.target = target;
    }
}

export class Remainder implements ImplicitlyCopyable {
    readonly count: Id<Binding> | null;
    readonly skipped: Id<Binding> | null;
    readonly tail: Id<Binding> | null;
    readonly fixed: boolean;

    constructor(count: Id<Binding> | null, skipped: Id<Binding> | null, tail: Id<Binding> | null, fixed: boolean) {
        this.count = count;
        this.skipped = skipped;
        this.tail = tail;
        this.fixed = fixed;
    }
}

export class Decompose implements ImplicitlyCopyable {
    readonly owner: Id<Expression>;
    readonly named: Run<Destination>;
    readonly rest: Remainder | null;
    readonly width: uint32;

    constructor(owner: Id<Expression>, named: Run<Destination>, rest: Remainder | null, width: uint32) {
        this.owner = owner;
        this.named = named;
        this.rest = rest;
        this.width = width;
    }
}

export class Installed implements ImplicitlyCopyable {
    readonly owner: Id<Binding>;
    readonly position: uint32;
    readonly place: Id<Expression>;
    readonly value: Id<Expression>;
    constructor(owner: Id<Binding>, position: uint32, place: Id<Expression>, value: Id<Expression>) {
        this.owner = owner;
        this.position = position;
        this.place = place;
        this.value = value;
    }
}

export class FilledObject implements ImplicitlyCopyable {
    readonly owner: Id<Binding>;
    constructor(owner: Id<Binding>) { this.owner = owner; }
}
