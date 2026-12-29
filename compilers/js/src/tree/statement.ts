import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding, Label } from "./binding.js";
import type { Run } from "./run.js";
import type { Block } from "./block.js";
import type { Expression } from "./expression.js";

export class Evaluate implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        this.value = value;
    }
}

export class Constant implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(binding: Id<Binding>, value: Id<Expression>) {
        this.binding = binding;
        this.value = value;
    }
}

export class ArrayPattern implements ImplicitlyCopyable {
    readonly bindings: Run<Binding>;
    readonly rest: boolean;
    readonly value: Id<Expression>;

    constructor(bindings: Run<Binding>, rest: boolean, value: Id<Expression>) {
        this.bindings = bindings;
        this.rest = rest;
        this.value = value;
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly value: Id<Expression> | null;

    constructor(binding: Id<Binding>, value: Id<Expression> | null) {
        this.binding = binding;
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

export class Case implements ImplicitlyCopyable {
    readonly key: Id<Expression>;
    readonly body: Block | null;
    readonly next: Id<Case> | null;

    constructor(key: Id<Expression>, body: Block | null, next: Id<Case> | null) {
        this.key = key;
        this.body = body;
        this.next = next;
    }
}

export class Switch implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly first: Id<Case>;
    readonly otherwise: Block | null;

    constructor(value: Id<Expression>, first: Id<Case>, otherwise: Block | null) {
        this.value = value;
        this.first = first;
        this.otherwise = otherwise;
    }
}

export class If implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly yes: Block;
    readonly no: Block | null;

    constructor(test: Id<Expression>, yes: Block, no: Block | null) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

export class ForOf implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;
    readonly item: Id<Binding>;
    readonly sequence: Id<Expression>;
    readonly body: Block;

    readonly waits: boolean;

    constructor(label: Id<Label> | null, item: Id<Binding>, sequence: Id<Expression>, body: Block, waits: boolean) {
        this.waits = waits;
        this.label = label;
        this.item = item;
        this.sequence = sequence;
        this.body = body;
    }
}

export class Repeat implements ImplicitlyCopyable {
    readonly index: Id<Binding> | null;
    readonly label: Id<Label> | null;
    readonly test: Id<Expression> | null;
    readonly step: Id<Expression> | null;
    readonly body: Block;

    constructor(
        label: Id<Label> | null,
        test: Id<Expression> | null,
        step: Id<Expression> | null,
        body: Block,
        index: Id<Binding> | null,
    ) {
        this.index = index;
        this.label = label;
        this.test = test;
        this.step = step;
        this.body = body;
    }
}

// The body runs before the first test, and `Continue` goes to the test.
export class DoWhile implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;
    readonly body: Block;
    readonly test: Id<Expression>;

    constructor(label: Id<Label> | null, body: Block, test: Id<Expression>) {
        this.label = label;
        this.body = body;
        this.test = test;
    }
}

export class Break implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;

    constructor(label: Id<Label> | null) {
        this.label = label;
    }
}

export class Continue implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;

    constructor(label: Id<Label> | null) {
        this.label = label;
    }
}

export class Caught implements ImplicitlyCopyable {
    readonly binding: Id<Binding> | null;
    readonly handler: Block;
    readonly finalizer: Block | null;

    constructor(binding: Id<Binding> | null, handler: Block, finalizer: Block | null) {
        this.binding = binding;
        this.handler = handler;
        this.finalizer = finalizer;
    }
}

export class Finalized implements ImplicitlyCopyable {
    readonly finalizer: Block;

    constructor(finalizer: Block) {
        this.finalizer = finalizer;
    }
}

export class Protect implements ImplicitlyCopyable {
    readonly body: Block;
    readonly exit: Caught | Finalized;

    constructor(body: Block, exit: Caught | Finalized) {
        this.body = body;
        this.exit = exit;
    }
}

export class Group implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;
    readonly body: Block;

    constructor(label: Id<Label> | null, body: Block) {
        this.label = label;
        this.body = body;
    }
}

// A statement and the one after it. Several blocks can end with the same row, so nothing in it declares a binding.
export class Tail implements ImplicitlyCopyable {
    readonly statement: Id<Statement>;
    readonly rest: Id<Statement>;

    constructor(statement: Id<Statement>, rest: Id<Statement>) {
        this.statement = statement;
        this.rest = rest;
    }
}

export type Statement =
    | Evaluate
    | Constant
    | ArrayPattern
    | Variable
    | Return
    | Raise
    | Switch
    | If
    | ForOf
    | Repeat
    | DoWhile
    | Break
    | Continue
    | Protect
    | Group
    | Tail;
