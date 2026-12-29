import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Intrinsic } from "./intrinsic.js";
import type { FloatLiteral, IntegerLiteral, Keyword, TextLiteral, TruthLiteral, WideLiteral } from "./literal.js";
import type { BinaryOperator, UnaryOperator } from "./operator.js";
import type { Routine, RoutineForm } from "./routine.js";
import type { Run } from "./run.js";

export class Reference implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;

    constructor(binding: Id<Binding>) {
        design();
    }
}

export class Member implements ImplicitlyCopyable {
    readonly object: Id<Expression>;
    readonly name: string;

    constructor(object: Id<Expression>, name: string) {
        design();
    }
}

export class Element implements ImplicitlyCopyable {
    readonly object: Id<Expression>;
    readonly index: Id<Expression>;

    constructor(object: Id<Expression>, index: Id<Expression>) {
        design();
    }
}

export class Invoke implements ImplicitlyCopyable {
    readonly callee: Id<Expression>;
    readonly inputs: Run<Expression>;

    constructor(callee: Id<Expression>, inputs: Run<Expression>) {
        design();
    }
}

export class Create implements ImplicitlyCopyable {
    readonly callee: Id<Expression>;
    readonly inputs: Run<Expression>;

    constructor(callee: Id<Expression>, inputs: Run<Expression>) {
        design();
    }
}

export class Unary implements ImplicitlyCopyable {
    readonly operator: UnaryOperator;
    readonly operand: Id<Expression>;

    constructor(operator: UnaryOperator, operand: Id<Expression>) {
        design();
    }
}

export class Binary implements ImplicitlyCopyable {
    readonly operator: BinaryOperator;
    readonly left: Id<Expression>;
    readonly right: Id<Expression>;

    constructor(operator: BinaryOperator, left: Id<Expression>, right: Id<Expression>) {
        design();
    }
}

export class Choice implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly yes: Id<Expression>;
    readonly no: Id<Expression>;

    constructor(test: Id<Expression>, yes: Id<Expression>, no: Id<Expression>) {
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

export class Sequence implements ImplicitlyCopyable {
    readonly items: Run<Expression>;

    constructor(items: Run<Expression>) {
        design();
    }
}

export class ArrayBuild implements ImplicitlyCopyable {
    readonly items: Run<Expression>;

    constructor(items: Run<Expression>) {
        design();
    }
}

export class FieldValue implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: Id<Expression>;

    constructor(name: string, value: Id<Expression>) {
        design();
    }
}

export class ObjectBuild implements ImplicitlyCopyable {
    readonly fields: Run<FieldValue>;

    /** [lld] Ordinary data fields only. Never install or copy a prototype. */
    constructor(fields: Run<FieldValue>) {
        design();
    }
}

export class Arrow implements ImplicitlyCopyable {
    readonly routine: Routine;
    readonly rest: boolean;

    readonly waits: boolean;

    constructor(routine: Routine, rest: boolean, waits: boolean) {
        design();
    }
}

export class Anonymous implements ImplicitlyCopyable {
    readonly form: RoutineForm;
    readonly routine: Routine;

    constructor(form: RoutineForm, routine: Routine) {
        design();
    }
}

export class YieldValue implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;

    /** [lld] Preserve the selected delegation on a native yield. */
    readonly delegated: boolean;
    constructor(value: Id<Expression> | null, delegated: boolean) {
        design();
    }
}

export class Spread implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        design();
    }
}

export type Expression =
    | Reference
    | Intrinsic
    | Keyword
    | TextLiteral
    | TruthLiteral
    | IntegerLiteral
    | WideLiteral
    | FloatLiteral
    | Member
    | Element
    | Invoke
    | Create
    | Unary
    | Binary
    | Choice
    | Assign
    | Sequence
    | ArrayBuild
    | ObjectBuild
    | Arrow
    | Anonymous
    | YieldValue
    | Spread;
