import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding, Label } from "./binding.js";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Expression } from "./expression.js";

export class Evaluate implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        design();
    }
}

export class Constant implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(binding: Id<Binding>, value: Id<Expression>) {
        design();
    }
}

/** [lld] A dense native declaration pattern for a checked sequence of direct bindings. */
export class ArrayPattern implements ImplicitlyCopyable {
    /** [lld] Names in JS declaration order, with the rest binding last if present. */
    readonly bindings: Run<Binding>;
    /** [lld] Emit the last binding with a rest prefix. */
    readonly rest: boolean;
    /** [lld] The one source expression, evaluated by the declaration. */
    readonly value: Id<Expression>;

    /** [lld] Use only when JS iteration and rest collection perform the exact selected acquisitions. */
    constructor(bindings: Run<Binding>, rest: boolean, value: Id<Expression>) {
        design();
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly value: Id<Expression> | null;

    constructor(binding: Id<Binding>, value: Id<Expression> | null) {
        design();
    }
}

export class Return implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;

    constructor(value: Id<Expression> | null) {
        design();
    }
}

export class Raise implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        design();
    }
}

/** [lld] A null body shares the following label. The last label owns the body exactly once. */
export class Case implements ImplicitlyCopyable {
    readonly key: Id<Expression>;
    readonly body: Block | null;
    readonly next: Id<Case> | null;

    constructor(key: Id<Expression>, body: Block | null, next: Id<Case> | null) {
        design();
    }
}

export class Switch implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly first: Id<Case>;
    readonly otherwise: Block | null;

    constructor(value: Id<Expression>, first: Id<Case>, otherwise: Block | null) {
        design();
    }
}

export class If implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly yes: Block;
    readonly no: Block | null;

    constructor(test: Id<Expression>, yes: Block, no: Block | null) {
        design();
    }
}

export class ForOf implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;
    readonly item: Id<Binding>;
    readonly sequence: Id<Expression>;
    readonly body: Block;

    readonly waits: boolean;

    constructor(label: Id<Label> | null, item: Id<Binding>, sequence: Id<Expression>, body: Block, waits: boolean) {
        design();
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
        design();
    }
}

export class DoWhile implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;
    readonly body: Block;
    readonly test: Id<Expression>;

    constructor(label: Id<Label> | null, body: Block, test: Id<Expression>) {
        design();
    }
}

export class Break implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;

    constructor(label: Id<Label> | null) {
        design();
    }
}

export class Continue implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;

    constructor(label: Id<Label> | null) {
        design();
    }
}

export class Caught implements ImplicitlyCopyable {
    readonly binding: Id<Binding> | null;
    readonly handler: Block;
    readonly finalizer: Block | null;

    constructor(binding: Id<Binding> | null, handler: Block, finalizer: Block | null) {
        design();
    }
}

export class Finalized implements ImplicitlyCopyable {
    readonly finalizer: Block;

    constructor(finalizer: Block) {
        design();
    }
}

export class Protect implements ImplicitlyCopyable {
    readonly body: Block;
    readonly exit: Caught | Finalized;

    constructor(body: Block, exit: Caught | Finalized) {
        design();
    }
}

export class Group implements ImplicitlyCopyable {
    readonly label: Id<Label> | null;
    readonly body: Block;

    constructor(label: Id<Label> | null, body: Block) {
        design();
    }
}

export class Tail implements ImplicitlyCopyable {
    readonly statement: Id<Statement>;
    readonly rest: Id<Statement>;

    constructor(statement: Id<Statement>, rest: Id<Statement>) {
        design();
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
