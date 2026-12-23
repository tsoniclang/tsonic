import type { PatternText } from "../patterns/pattern.js";
import { NameRole, Primitive, StaticAtom, Modifier, Literal, LoopExit } from "./leaves.js";
import type { Siblings } from "./children.js";
import { type ImplicitlyCopyable } from "../platform/core.js";
import type { NameId } from "./node.js";
import { type Expression } from "./expression.js";
import { type Statement } from "./statement.js";
import { type TypeSyntax } from "./type-syntax.js";
import { type Declaration } from "./declaration.js";

export class Identifier implements ImplicitlyCopyable {
    readonly role: NameRole;
    readonly name: NameId;

    constructor(role: NameRole, name: NameId) {
        this.role = role;
        this.name = name;
    }
}

export class TextLiteral implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) { this.text = text; }
}

export class ModulePath implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) { this.text = text; }
}

export class Module implements ImplicitlyCopyable {
    readonly items: Siblings;

    constructor(items: Siblings) { this.items = items; }
}

export type Production = Module | Identifier | TextLiteral | PatternText | ModulePath | Literal | Modifier | LoopExit
    | Primitive | StaticAtom | Expression | Statement | TypeSyntax | Declaration;
