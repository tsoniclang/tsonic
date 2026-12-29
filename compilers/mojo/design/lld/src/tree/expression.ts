import { design } from "../../design.js";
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
        design();
    }
}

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

    readonly byReference: boolean;

    constructor(callee: Id<Expression>, inputs: Run<Expression>, byReference: boolean) {
        design();
    }
}

export class Specialize implements ImplicitlyCopyable {
    readonly callee: Id<Binding>;
    readonly inputs: Run<Type>;

    constructor(callee: Id<Binding>, inputs: Run<Type>) {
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

export class Take implements ImplicitlyCopyable {
    readonly place: Id<Expression>;

    constructor(place: Id<Expression>) {
        design();
    }
}

export class Member implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly name: string;

    readonly inputs: Run<Type> | null;

    constructor(value: Id<Expression>, name: string, inputs: Run<Type> | null) {
        design();
    }
}

export class ByteRange implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly start: Id<Expression>;
    readonly end: Id<Expression>;

    constructor(value: Id<Expression>, start: Id<Expression>, end: Id<Expression>) {
        design();
    }
}

export class Subscript implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly index: Id<Expression>;

    constructor(value: Id<Expression>, index: Id<Expression>) {
        design();
    }
}

export class Load implements ImplicitlyCopyable {
    readonly pointer: Id<Expression>;
    readonly change: boolean | null;

    constructor(pointer: Id<Expression>, change: boolean | null) {
        design();
    }
}

export class Named implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: Id<Expression>;

    constructor(name: string, value: Id<Expression>) {
        design();
    }
}

export class ListLiteral implements ImplicitlyCopyable {
    readonly items: Run<Expression>;

    constructor(items: Run<Expression>) {
        design();
    }
}

export class TypeValue implements ImplicitlyCopyable {
    readonly type: Id<Type>;

    constructor(type: Id<Type>) {
        design();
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
