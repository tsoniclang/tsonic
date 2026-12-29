import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Intrinsic } from "./intrinsic.js";
import type {
    FloatLiteral,
    IntegerLiteral,
    Keyword,
    PatternLiteral,
    TextLiteral,
    TruthLiteral,
    WideLiteral,
} from "./literal.js";
import type { BinaryOperator, UnaryOperator } from "./operator.js";
import type { Routine, RoutineForm } from "./routine.js";
import type { Run } from "./run.js";

export class Reference implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;

    constructor(binding: Id<Binding>) {
        this.binding = binding;
    }
}

export class Member implements ImplicitlyCopyable {
    readonly object: Id<Expression>;
    readonly name: string;

    constructor(object: Id<Expression>, name: string) {
        this.object = object;
        this.name = name;
    }
}

export class Element implements ImplicitlyCopyable {
    readonly object: Id<Expression>;
    readonly index: Id<Expression>;

    constructor(object: Id<Expression>, index: Id<Expression>) {
        this.object = object;
        this.index = index;
    }
}

export class Invoke implements ImplicitlyCopyable {
    readonly callee: Id<Expression>;
    readonly inputs: Run<Expression>;

    constructor(callee: Id<Expression>, inputs: Run<Expression>) {
        this.callee = callee;
        this.inputs = inputs;
    }
}

// The callee is an intrinsic, a binding or a member of one.
export class Create implements ImplicitlyCopyable {
    readonly callee: Id<Expression>;
    readonly inputs: Run<Expression>;

    constructor(callee: Id<Expression>, inputs: Run<Expression>) {
        this.callee = callee;
        this.inputs = inputs;
    }
}

export class Unary implements ImplicitlyCopyable {
    readonly operator: UnaryOperator;
    readonly operand: Id<Expression>;

    constructor(operator: UnaryOperator, operand: Id<Expression>) {
        this.operator = operator;
        this.operand = operand;
    }
}

export class Binary implements ImplicitlyCopyable {
    readonly operator: BinaryOperator;
    readonly left: Id<Expression>;
    readonly right: Id<Expression>;

    constructor(operator: BinaryOperator, left: Id<Expression>, right: Id<Expression>) {
        this.operator = operator;
        this.left = left;
        this.right = right;
    }
}

export class Choice implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly yes: Id<Expression>;
    readonly no: Id<Expression>;

    constructor(test: Id<Expression>, yes: Id<Expression>, no: Id<Expression>) {
        this.test = test;
        this.yes = yes;
        this.no = no;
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

export class Sequence implements ImplicitlyCopyable {
    readonly items: Run<Expression>;

    constructor(items: Run<Expression>) {
        this.items = items;
    }
}

export class ArrayBuild implements ImplicitlyCopyable {
    readonly items: Run<Expression>;

    constructor(items: Run<Expression>) {
        this.items = items;
    }
}

export class FieldValue implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: Id<Expression>;

    constructor(name: string, value: Id<Expression>) {
        this.name = name;
        this.value = value;
    }
}

export class ObjectBuild implements ImplicitlyCopyable {
    readonly fields: Run<FieldValue>;

    readonly prototypeOf: Id<Expression> | null;

    constructor(fields: Run<FieldValue>, prototypeOf: Id<Expression> | null) {
        this.fields = fields;
        this.prototypeOf = prototypeOf;
    }
}

export class Arrow implements ImplicitlyCopyable {
    readonly routine: Routine;
    // The last parameter takes the rest of the inputs.
    readonly rest: boolean;

    readonly waits: boolean;

    constructor(routine: Routine, rest: boolean, waits: boolean) {
        this.waits = waits;
        this.routine = routine;
        this.rest = rest;
    }
}

// An unnamed function expression, used to start a generator in place.
export class Anonymous implements ImplicitlyCopyable {
    readonly form: RoutineForm;
    readonly routine: Routine;

    constructor(form: RoutineForm, routine: Routine) {
        this.form = form;
        this.routine = routine;
    }
}

export class YieldValue implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;

    constructor(value: Id<Expression> | null) {
        this.value = value;
    }
}

// The elements of an array as inputs of a call.
export class Spread implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        this.value = value;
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
    | PatternLiteral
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
