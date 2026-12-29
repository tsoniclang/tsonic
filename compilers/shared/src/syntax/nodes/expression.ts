import { UnaryOperator, BinaryOperator } from "../tokens/operation-roles.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";
import type { FunctionModifier } from "../tokens/modifier.js";

export class Unary implements ImplicitlyCopyable {
    readonly operator: UnaryOperator;
    readonly operand: Child;
    readonly literalOnly: boolean;

    constructor(operator: UnaryOperator, operand: Child, literalOnly: boolean) {
        this.operator = operator;
        this.operand = operand;
        this.literalOnly = literalOnly;
    }
}

export class Binary implements ImplicitlyCopyable {
    readonly operator: BinaryOperator;
    readonly left: Child;
    readonly right: Child;
    readonly literalOnly: boolean;

    constructor(operator: BinaryOperator, left: Child, right: Child, literalOnly: boolean) {
        this.operator = operator;
        this.left = left;
        this.right = right;
        this.literalOnly = literalOnly;
    }
}

export class Conditional implements ImplicitlyCopyable {
    readonly test: Child;
    readonly consequent: Child;
    readonly alternative: Child;

    constructor(test: Child, consequent: Child, alternative: Child) {
        this.test = test;
        this.consequent = consequent;
        this.alternative = alternative;
    }
}

export class Member implements ImplicitlyCopyable {
    readonly receiver: Child;
    readonly name: Child;

    constructor(receiver: Child, name: Child) {
        this.receiver = receiver;
        this.name = name;
    }
}

export class Index implements ImplicitlyCopyable {
    readonly receiver: Child;
    readonly index: Child;

    constructor(receiver: Child, index: Child) {
        this.receiver = receiver;
        this.index = index;
    }
}

export class Call implements ImplicitlyCopyable {
    readonly callee: Child;
    readonly typeArguments: Child | null;
    readonly inputs: Siblings;

    constructor(callee: Child, typeArguments: Child | null, inputs: Siblings) {
        this.callee = callee;
        this.typeArguments = typeArguments;
        this.inputs = inputs;
    }
}

export class Construct implements ImplicitlyCopyable {
    readonly target: Child;
    readonly inputs: Siblings;

    constructor(target: Child, inputs: Siblings) {
        this.target = target;
        this.inputs = inputs;
    }
}

// `[a, b]`
export class ArrayLiteral implements ImplicitlyCopyable {
    readonly elements: Siblings;

    constructor(elements: Siblings) {
        this.elements = elements;
    }
}

// `...list`
export class Spread implements ImplicitlyCopyable {
    readonly operand: Child;

    constructor(operand: Child) {
        this.operand = operand;
    }
}

// `{ name: value }`
export class RecordLiteral implements ImplicitlyCopyable {
    readonly fields: Siblings;

    constructor(fields: Siblings) {
        this.fields = fields;
    }
}

// In `{ name }` both have the same place.
export class FieldValue implements ImplicitlyCopyable {
    readonly name: Child;
    readonly value: Child;

    constructor(name: Child, value: Child) {
        this.name = name;
        this.value = value;
    }
}

// The texts and the expressions between two backquotes, in their order.
export class Template implements ImplicitlyCopyable {
    readonly parts: Siblings;

    constructor(parts: Siblings) {
        this.parts = parts;
    }
}

export class Arrow implements ImplicitlyCopyable {
    readonly parameters: Siblings;
    readonly annotation: Child | null;
    readonly body: Child;
    readonly suspension: FunctionModifier | null;

    constructor(parameters: Siblings, annotation: Child | null, body: Child, suspension: FunctionModifier | null) {
        this.parameters = parameters;
        this.annotation = annotation;
        this.body = body;
        this.suspension = suspension;
    }
}

export type Expression =
    | Unary
    | Binary
    | Conditional
    | Member
    | Index
    | Call
    | Construct
    | ArrayLiteral
    | Spread
    | RecordLiteral
    | FieldValue
    | Template
    | Arrow;
