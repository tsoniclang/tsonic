import type { Literal } from "./expression.js";

export class Deprecation {
    readonly label: string;
    readonly text: string;
    constructor(label: string, text: string) {
        this.label = label;
        this.text = text;
    }
}

export class Argument {
    readonly name: string;
    readonly value: string | Literal;
    constructor(name: string, value: string | Literal) {
        this.name = name;
        this.value = value;
    }
}

// An index addresses a field of a struct or an input of a method.
export class Attribute {
    readonly index: uint32 | null;
    readonly name: string;
    arguments: Argument[];
    constructor(index: uint32 | null, name: string) {
        this.index = index;
        this.name = name;
        this.arguments = [];
    }
}
