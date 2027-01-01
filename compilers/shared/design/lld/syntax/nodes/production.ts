/** [lld]
 * Data and work: `Production` union, module, identifier with name id, quoted text and path, and the modifier of a
 *   function
 * Excludes: reverse projection to a tag
 */

import { design } from "../../design.js";
import type { SlashLiteral } from "./pattern.js";
import { NameRole, Primitive, StaticAtom, Modifier, Literal, LoopExit, CaseLabel } from "../tokens/leaves.js";
import type { Destructured } from "./parts.js";
import type { Siblings } from "./children.js";
import { type owned, type ImplicitlyCopyable } from "../../platform/core.js";
import type { NameId } from "./node.js";
import { type Expression } from "./expression.js";
import { type Statement } from "./statement.js";
import { type TypeSyntax } from "./type-syntax.js";
import { type Declaration } from "./declaration.js";
import type { FunctionModifier } from "../tokens/modifier.js";

export class Identifier implements ImplicitlyCopyable {
    readonly role: NameRole;
    readonly name: NameId;

    constructor(role: NameRole, name: NameId) {
        design();
    }
}

export class TextLiteral implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: owned<string>) {
        design();
    }
}

export class ModulePath implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: owned<string>) {
        design();
    }
}

export class Module implements ImplicitlyCopyable {
    readonly items: Siblings;

    constructor(items: Siblings) {
        design();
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

export function externalClass(data: Production): boolean {
    design();
}

export function suspensionOf(data: Production): FunctionModifier | null {
    design();
}
