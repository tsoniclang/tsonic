import { design } from "../../design.js";
import type { Type } from "./type.js";
import type { Reference } from "./expression.js";
import type { ImplicitlyCopyable } from "@platform/core";

/** [lld] Native statements use routine-local expression, variable and block indices. Source ranges remain attached to emitted nodes. */
export class Line implements ImplicitlyCopyable {
    readonly path: string;
    readonly line: uint32;
    readonly column: uint32;
    readonly hidden: boolean;
    constructor(path: string, line: uint32, column: uint32, hidden: boolean) {
        design();
    }
}

export class Declare {
    readonly variable: uint32;
    readonly initial: uint32 | null;
    readonly usingValue: boolean;
    /** [lld] An input temporary without a source address owns the materialization instead of binding ref readonly to an rvalue. */
    materialized: boolean;
    /** [lld] A temporary selected by Use.save can inherit an authored suggestion without declaring the source binding. */
    savedOperand: boolean;
    /** [lld] Permission from the selected local only. Check the final address before binding the reference. */
    lendInitial: boolean;
    constructor(variable: uint32, initial: uint32 | null, usingValue: boolean) {
        design();
    }
}

export class Evaluate {
    readonly value: uint32;
    constructor(value: uint32) {
        design();
    }
}

export class Assign {
    readonly target: uint32;
    readonly value: uint32;
    readonly operator: string;
    constructor(target: uint32, value: uint32, operator: string) {
        design();
    }
}

export class If {
    readonly condition: uint32;
    readonly yes: uint32;
    readonly no: uint32 | null;
    constructor(condition: uint32, yes: uint32, no: uint32 | null) {
        design();
    }
}

export class While {
    readonly condition: uint32;
    readonly body: uint32;
    readonly after: boolean;
    constructor(condition: uint32, body: uint32, after: boolean) {
        design();
    }
}

/** [lld] Initial and advance are native statement indices for a declaration, assignment or evaluated header component. Condition is an expression. No component may duplicate an evaluation. */
export class For {
    readonly initial: uint32 | null;
    readonly condition: uint32 | null;
    readonly advance: uint32 | null;
    readonly body: uint32;
    constructor(initial: uint32 | null, condition: uint32 | null, advance: uint32 | null, body: uint32) {
        design();
    }
}

export class ForEach {
    readonly variable: uint32;
    readonly collection: uint32;
    readonly body: uint32;
    readonly asynchronous: boolean;
    /** [lld] The item is a place of the traversed span and is read by reference. */
    byRef: boolean;
    constructor(variable: uint32, collection: uint32, body: uint32, asynchronous: boolean) {
        design();
    }
}

export class Case {
    readonly values: uint32[];
    readonly body: uint32;
    readonly otherwise: boolean;
    readonly guard: uint32 | null;
    constructor(values: owned<uint32[]>, body: uint32, otherwise: boolean, guard: uint32 | null) {
        design();
    }
}

export class Switch {
    readonly subject: uint32;
    readonly arms: Case[];
    constructor(subject: uint32, arms: owned<Case[]>) {
        design();
    }
}

/** [lld] A local iterator with a caught advancement. The selector and continuation preserve early transfers to the containing method. */
export class Reader {
    readonly method: string;
    readonly cursor: string;
    readonly more: string;
    readonly selector: uint32;
    readonly continuation: uint32;
    constructor(method: string, cursor: string, more: string, selector: uint32, continuation: uint32) {
        design();
    }
}

export class Try {
    /** [lld] First effective cleanup entry for an ordinary call with one failure group, no waiting or closing continuation and no surviving ownership change. */
    residual: uint32 | null;
    /** [lld] Residual transfer for the private Closed exception from an await. Disjoint from a language Fault. */
    closing: uint32 | null;
    delayed: string;
    reader: Reader | null;
    readonly body: uint32;
    readonly fault: uint32 | null;
    readonly handler: uint32 | null;
    readonly finalizer: uint32 | null;
    constructor(body: uint32, fault: uint32 | null, handler: uint32 | null, finalizer: uint32 | null) {
        design();
    }
}

export class Return {
    readonly value: uint32 | null;
    readonly byRef: boolean;
    constructor(value: uint32 | null, byRef: boolean) {
        design();
    }
}

export class Raise {
    /** [lld] The indexed expression was created at an explicit source throw. Its constant site belongs to the fault. */
    located: boolean;
    readonly failure: uint32 | null;
    constructor(failure: uint32 | null) {
        design();
    }
}

export class Break {
    readonly label: string;
    constructor(label: string) {
        design();
    }
}

/** [lld] The loop block owning the advance, or null for a direct continue with no explicit step. */
export class Continue {
    readonly target: uint32 | null;
    constructor(target: uint32 | null) {
        design();
    }
}

export class Label {
    readonly number: uint32;
    constructor(number: uint32) {
        design();
    }
}

export class Goto {
    readonly target: uint32;
    constructor(target: uint32) {
        design();
    }
}

export class Yield {
    readonly value: uint32 | null;
    constructor(value: uint32 | null) {
        design();
    }
}

/** [lld] Declare the separately written routine in its enclosing block. Do not print a second module-level copy. */
export class LocalFunction {
    readonly method: uint32;
    constructor(method: uint32) {
        design();
    }
}

export class BlockStatement {
    readonly block: uint32;
    constructor(block: uint32) {
        design();
    }
}

/** [lld] A stored receiver type identifies a selected hook requiring an addressable home in a consuming release frame. */
export class ReleaseValue {
    storedReceiver: Type | null;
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
    /** [lld] Empty for no physical end. Use the physical declaration’s selected operation, including for a nested field. */
    readonly endMethod: string;
    constructor(place: owned<Reference>, hook: uint32 | null, endMethod: string) {
        design();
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
