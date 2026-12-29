import { design } from "../../design.js";
import type { Literal } from "./expression.js";

export class Deprecation {
    readonly label: string;
    readonly text: string;
    constructor(label: string, text: string) {
        design();
    }
}

export class Argument {
    readonly name: string;
    readonly value: string | Literal;
    constructor(name: string, value: string | Literal) {
        design();
    }
}

export class Attribute {
    readonly index: uint32 | null;
    readonly name: string;
    arguments: Argument[];
    constructor(index: uint32 | null, name: string) {
        design();
    }
}
