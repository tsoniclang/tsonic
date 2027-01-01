import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Block } from "./block.js";
import type { Expression } from "./expression.js";
import type { Routine } from "./routine.js";
import type { Run } from "./run.js";
import type { Type } from "./type.js";

// `used` is false if the expression has a value that nothing needs. Mojo wants to see that in the text.
export class Evaluate implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly used: boolean;

    constructor(value: Id<Expression>, used: boolean) {
        this.value = value;
        this.used = used;
    }
}

// A call whose native function gives `Never`. Nothing follows it.
export class Stop implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        this.value = value;
    }
}

export class BeforeCall implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly call: Id<Expression>;

    constructor(binding: Id<Binding>, call: Id<Expression>) {
        this.binding = binding;
        this.call = call;
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly type: Id<Type>;
    readonly value: Id<Expression> | null;

    constructor(binding: Id<Binding>, type: Id<Type>, value: Id<Expression> | null) {
        this.binding = binding;
        this.type = type;
        this.value = value;
    }
}

export class Assign implements ImplicitlyCopyable {
    readonly target: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(target: Id<Expression>, value: Id<Expression>) {
        this.target = target;
        this.value = value;
    }
}

export class Return implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;

    constructor(value: Id<Expression> | null) {
        this.value = value;
    }
}

export class Raise implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        this.value = value;
    }
}

export class If implements ImplicitlyCopyable {
    compileTime: boolean;
    readonly test: Id<Expression>;
    readonly yes: Block;
    readonly no: Block | null;

    constructor(test: Id<Expression>, yes: Block, no: Block | null) {
        this.compileTime = false;
        this.test = test;
        this.yes = yes;
        this.no = no !== null && no.count === 0 ? null : no;
    }
}

// A read round with a binding supplied by the collection.
export class For implements ImplicitlyCopyable {
    readonly binding: Id<Binding> | null;
    readonly view: Id<Expression>;
    readonly body: Block;

    constructor(binding: Id<Binding> | null, view: Id<Expression>, body: Block) {
        this.binding = binding;
        this.view = view;
        this.body = body;
    }
}

// Without a test the loop ends only with `break`.
export class While implements ImplicitlyCopyable {
    readonly test: Id<Expression> | null;
    readonly body: Block;

    constructor(test: Id<Expression> | null, body: Block) {
        this.test = test;
        this.body = body;
    }
}

// What gets an error, under the name of `error`.
export class Handler implements ImplicitlyCopyable {
    readonly error: Id<Binding> | null;
    readonly body: Block;

    constructor(error: Id<Binding> | null, body: Block) {
        this.error = error;
        this.body = body;
    }
}

// `try` with `except`, with `finally`, or with both.
export class Protect implements ImplicitlyCopyable {
    readonly body: Block;
    readonly handler: Handler | null;
    readonly finalizer: Block | null;

    constructor(body: Block, handler: Handler | null, finalizer: Block | null) {
        this.body = body;
        this.handler = handler;
        this.finalizer = finalizer;
    }
}

export class Jump implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
    same(other: Jump): boolean {
        return this.text === other.text;
    }
}

// Both belong to the innermost loop. Mojo has no labels.
export const jumpBreak = new Jump("break");
export const jumpContinue = new Jump("continue");

// A kernel takes its captures by value. A round reads the listed inputs
// and can change its other captures for the duration of the call.
export class Capturing implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly routine: Routine;
    readonly reads: Run<Binding> | null;

    constructor(binding: Id<Binding>, routine: Routine, reads: Run<Binding> | null) {
        this.binding = binding;
        this.routine = routine;
        this.reads = reads;
    }
}

// A variable or reference whose type follows from its initializer.
// One consuming call binds its tuple members together, in field order.
export class Destructure implements ImplicitlyCopyable {
    readonly bindings: Run<Binding>;
    readonly value: Id<Expression>;
    constructor(bindings: Run<Binding>, value: Id<Expression>) {
        this.bindings = bindings;
        this.value = value;
    }
}

export class Inferred implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly value: Id<Expression>;
    readonly reference: boolean;

    constructor(binding: Id<Binding>, value: Id<Expression>, reference: boolean) {
        this.reference = reference;
        this.binding = binding;
        this.value = value;
    }
}

export class MatchCase implements ImplicitlyCopyable {
    readonly key: Id<Expression>;
    readonly body: Block;

    constructor(key: Id<Expression>, body: Block) {
        this.key = key;
        this.body = body;
    }
}

export class Match implements ImplicitlyCopyable {
    readonly subject: Id<Expression>;
    readonly cases: Run<MatchCase>;
    readonly otherwise: Block;

    constructor(subject: Id<Expression>, cases: Run<MatchCase>, otherwise: Block) {
        this.subject = subject;
        this.cases = cases;
        this.otherwise = otherwise;
    }
}

export type Statement =
    | Match
    | Capturing
    | Destructure
    | Inferred
    | Evaluate
    | Stop
    | BeforeCall
    | Variable
    | Assign
    | Return
    | Raise
    | If
    | For
    | While
    | Protect
    | Jump;
