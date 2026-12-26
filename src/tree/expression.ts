import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Literal } from "./literal.js";
import type { BinaryOperator } from "./operator.js";
import type { Run } from "./run.js";
import type { Id } from "@base/identity/id";

export class Variable implements ImplicitlyCopyable {
    readonly name: Id<Binding>;

    constructor(name: Id<Binding>) {
        this.name = name;
    }
}

export class Binary implements ImplicitlyCopyable {
    readonly left: Id<Expression>;
    readonly operator: BinaryOperator;
    readonly right: Id<Expression>;

    constructor(left: Id<Expression>, operator: BinaryOperator, right: Id<Expression>) {
        this.left = left;
        this.operator = operator;
        this.right = right;
    }
}

export class Negated implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        this.value = value;
    }
}

export class Invoke implements ImplicitlyCopyable {
    readonly module: string;
    readonly fails: boolean;
    readonly name: string;
    readonly inputs: Run<Expression>;

    constructor(module: string, name: string, inputs: Run<Expression>, fails: boolean) {
        this.fails = fails;
        this.module = module;
        this.name = name;
        this.inputs = inputs;
    }
}

export class TextValue implements ImplicitlyCopyable {
    readonly text: string;
    readonly ownedText: boolean;

    constructor(text: string, ownedText: boolean) {
        this.text = text;
        this.ownedText = ownedText;
    }
}

export class Builtin implements ImplicitlyCopyable {
    readonly path: string;
    readonly inputs: Run<Expression>;
    readonly propagate: boolean;

    constructor(path: string, inputs: Run<Expression>, propagate: boolean) {
        this.path = path;
        this.inputs = inputs;
        this.propagate = propagate;
    }
}

export class Cloned implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) { this.value = value; }
}

export class Template implements ImplicitlyCopyable {
    readonly parts: Run<Expression>;
    constructor(parts: Run<Expression>) { this.parts = parts; }
}

export type Expression = Template | TextValue | Builtin | Cloned | Literal | Variable | Binary | Negated | Invoke;
