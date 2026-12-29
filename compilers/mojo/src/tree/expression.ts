import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Intrinsic } from "./intrinsic.js";
import type { AbsentLiteral, FloatLiteral, IntegerLiteral, TextLiteral, TruthLiteral } from "./literal.js";
import type { BinaryOperator, UnaryOperator } from "./operator.js";
import type { Run } from "./run.js";
import type { Type } from "./type.js";

export class Reference implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;

    constructor(binding: Id<Binding>) {
        this.binding = binding;
    }
}

// The object in a function of its struct.
class Receiver implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
}

export type { Receiver };

export const receiver = new Receiver("self");

export class Invoke implements ImplicitlyCopyable {
    readonly callee: Id<Expression>;
    readonly inputs: Run<Expression>;

    // A native call whose declaration returns a place by reference.
    readonly byReference: boolean;

    constructor(callee: Id<Expression>, inputs: Run<Expression>, byReference: boolean) {
        this.callee = callee;
        this.inputs = inputs;
        this.byReference = byReference;
    }
}

// A function with the types that it cannot find out from its inputs, such as `whole[DType.int32]`.
export class Specialize implements ImplicitlyCopyable {
    readonly callee: Id<Binding>;
    readonly inputs: Run<Type>;

    constructor(callee: Id<Binding>, inputs: Run<Type>) {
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

// `yes if test else no`. Mojo computes the test first.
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

// `x^` moves the value out of a place.
export class Take implements ImplicitlyCopyable {
    readonly place: Id<Expression>;

    constructor(place: Id<Expression>) {
        this.place = place;
    }
}

// `value.name`
export class Member implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly name: string;

    readonly inputs: Run<Type> | null;

    constructor(value: Id<Expression>, name: string, inputs: Run<Type> | null) {
        this.value = value;
        this.name = name;
        this.inputs = inputs;
    }
}

export class ByteRange implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly start: Id<Expression>;
    readonly end: Id<Expression>;

    constructor(value: Id<Expression>, start: Id<Expression>, end: Id<Expression>) {
        this.value = value;
        this.start = start;
        this.end = end;
    }
}

export class Subscript implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly index: Id<Expression>;

    constructor(value: Id<Expression>, index: Id<Expression>) {
        this.value = value;
        this.index = index;
    }
}

// `pointer[]`, the place behind a pointer.
export class Load implements ImplicitlyCopyable {
    readonly pointer: Id<Expression>;
    // Only a borrowed pointer can replace a loan of its pointee. Null denotes an owner.
    readonly change: boolean | null;

    constructor(pointer: Id<Expression>, change: boolean | null) {
        this.pointer = pointer;
        this.change = change;
    }
}

// An input of a call by its name, `name=value`.
export class Named implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: Id<Expression>;

    constructor(name: string, value: Id<Expression>) {
        this.name = name;
        this.value = value;
    }
}

// `[a, b]`
export class ListLiteral implements ImplicitlyCopyable {
    readonly items: Run<Expression>;

    constructor(items: Run<Expression>) {
        this.items = items;
    }
}

// A type that is called, or that has a function, such as `List[Int32](capacity=4)`.
export class TypeValue implements ImplicitlyCopyable {
    readonly type: Id<Type>;

    constructor(type: Id<Type>) {
        this.type = type;
    }
}

export type Expression =
    | Reference
    | Receiver
    | Intrinsic
    | TextLiteral
    | TruthLiteral
    | IntegerLiteral
    | FloatLiteral
    | AbsentLiteral
    | ListLiteral
    | Invoke
    | Specialize
    | TypeValue
    | Unary
    | Binary
    | Choice
    | Take
    | Member
    | Load
    | Subscript
    | ByteRange
    | Named;
