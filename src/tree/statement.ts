import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Block } from "./block.js";
import type { Expression } from "./expression.js";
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
    readonly next: boolean;

    constructor(label: uint32, next: boolean) {
        this.label = label;
        this.next = next;
    }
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
    readonly depth: uint32;

    readonly native: boolean;

    constructor(value: Id<Expression>, depth: uint32, native: boolean) {
        this.native = native;
        this.value = value;
        this.depth = depth;
    }
}

export class Handled implements ImplicitlyCopyable {
    readonly error: Id<Binding>;
    readonly body: Block;
    readonly handler: Block;

    constructor(error: Id<Binding>, body: Block, handler: Block) {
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

export type Statement = Pair | Pause | Resume | Finalized | Handled | Storage | Destroy | Guarded | Construction | Initialize | Store | Declare | Assign | Evaluate | Return | Branch | Repeat | Jump;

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
