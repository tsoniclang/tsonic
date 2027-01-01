import type { SlashLiteral } from "./pattern.js";
import { NameRole, Primitive, StaticAtom, Modifier, Literal, LoopExit, CaseLabel } from "../tokens/leaves.js";
import type { Destructured } from "./parts.js";
import type { Siblings } from "./children.js";
import { type owned, is, type ImplicitlyCopyable } from "../../platform/core.js";
import type { NameId } from "./node.js";
import { Arrow, type Expression } from "./expression.js";
import { type Statement } from "./statement.js";
import { type TypeSyntax } from "./type-syntax.js";
import { Contract, type Declaration, Routine } from "./declaration.js";
import { contractExternalClass } from "../tokens/declaration-roles.js";
import type { FunctionModifier } from "../tokens/modifier.js";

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

    constructor(text: owned<string>) {
        this.text = text;
    }
}

export class ModulePath implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: owned<string>) {
        this.text = text;
    }
}

export class Module implements ImplicitlyCopyable {
    readonly items: Siblings;

    constructor(items: Siblings) {
        this.items = items;
    }
}

export type Production =
    | Module
    | Identifier
    | TextLiteral
    | SlashLiteral
    | ModulePath
    | Literal
    | Modifier
    | LoopExit
    | CaseLabel
    | Primitive
    | StaticAtom
    | Expression
    | Statement
    | Destructured
    | TypeSyntax
    | Declaration;

// A class whose operations have no body. The platform makes its values.
export function externalClass(data: Production): boolean {
    return is<Contract>(data) && data.role.same(contractExternalClass);
}

// What stands before a function, a method or an arrow. Null for an ordinary one and for anything else.
export function suspensionOf(data: Production): FunctionModifier | null {
    if (is<Routine>(data)) {
        return data.modifiers.suspension;
    }
    return is<Arrow>(data) ? data.suspension : null;
}
