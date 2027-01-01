import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Block } from "./block.js";
import type { Expression } from "./expression.js";
import type { Routine } from "./routine.js";
import type { Run } from "./run.js";
import type { Type } from "./type.js";

export class Evaluate implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly used: boolean;

    constructor(value: Id<Expression>, used: boolean) {
        design();
    }
}

/** [lld] A call whose native function gives `Never`. Nothing follows it. */
export class Stop implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        design();
    }
}

/** [lld] Declare the type of the unevaluated call before its protected assignment. */
export class BeforeCall implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly call: Id<Expression>;

    constructor(binding: Id<Binding>, call: Id<Expression>) {
        design();
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly type: Id<Type>;
    readonly value: Id<Expression> | null;

    constructor(binding: Id<Binding>, type: Id<Type>, value: Id<Expression> | null) {
        design();
    }
}

export class Assign implements ImplicitlyCopyable {
    readonly target: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(target: Id<Expression>, value: Id<Expression>) {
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

/** [lld] An empty second block is no second block. */
export class If implements ImplicitlyCopyable {
    compileTime: boolean;
    readonly test: Id<Expression>;
    readonly yes: Block;
    readonly no: Block | null;

    constructor(test: Id<Expression>, yes: Block, no: Block | null) {
        design();
    }
}

/** [lld] Null binding spells the native discard pattern. */
export class For implements ImplicitlyCopyable {
    readonly binding: Id<Binding> | null;
    readonly view: Id<Expression>;
    readonly body: Block;

    constructor(binding: Id<Binding> | null, view: Id<Expression>, body: Block) {
        design();
    }
}

export class While implements ImplicitlyCopyable {
    readonly test: Id<Expression> | null;
    readonly body: Block;

    constructor(test: Id<Expression> | null, body: Block) {
        design();
    }
}

export class Handler implements ImplicitlyCopyable {
    readonly error: Id<Binding> | null;
    readonly body: Block;

    constructor(error: Id<Binding> | null, body: Block) {
        design();
    }
}

export class Protect implements ImplicitlyCopyable {
    readonly body: Block;
    readonly handler: Handler | null;
    readonly finalizer: Block | null;

    constructor(body: Block, handler: Handler | null, finalizer: Block | null) {
        design();
    }
}

export class Jump implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
    same(other: Jump): boolean {
        design();
    }
}

export const jumpBreak = new Jump("break");
export const jumpContinue = new Jump("continue");

export class Capturing implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly routine: Routine;
    readonly reads: Run<Binding> | null;

    constructor(binding: Id<Binding>, routine: Routine, reads: Run<Binding> | null) {
        design();
    }
}

export class Destructure implements ImplicitlyCopyable {
    readonly bindings: Run<Binding>;
    readonly value: Id<Expression>;
    constructor(bindings: Run<Binding>, value: Id<Expression>) {
        design();
    }
}

export class Inferred implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly value: Id<Expression>;
    readonly reference: boolean;

    constructor(binding: Id<Binding>, value: Id<Expression>, reference: boolean) {
        design();
    }
}

export class MatchCase implements ImplicitlyCopyable {
    readonly key: Id<Expression>;
    readonly body: Block;

    constructor(key: Id<Expression>, body: Block) {
        design();
    }
}

export class Match implements ImplicitlyCopyable {
    readonly subject: Id<Expression>;
    readonly cases: Run<MatchCase>;
    readonly otherwise: Block;

    constructor(subject: Id<Expression>, cases: Run<MatchCase>, otherwise: Block) {
        design();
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
