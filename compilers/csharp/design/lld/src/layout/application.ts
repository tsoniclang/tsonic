import { design } from "../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { type Carrier } from "@types/rows/carrier";
import { type TypeId } from "@types/rows/type-rows";
import { Written } from "./scopes.js";

export class Argument implements ImplicitlyCopyable {
    readonly declaration: uint32;
    readonly position: uint32;
    readonly actual: Written;

    constructor(declaration: uint32, position: uint32, actual: Written) {
        design();
    }
}

export function generic(program: Program, definitions: Definitions, type: TypeId): boolean {
    design();
}

export function argumentsOf(program: Program, definitions: Definitions, owner: Written): Argument[] {
    design();
}

export function formKey(program: Program, definitions: Definitions, type: TypeId): uint32 {
    design();
}

/** [lld] The native container around an element: Block<Row<K, V>>. Null for an atomic word, whose form depends on the closed element. */
export function container(program: Program, type: TypeId | null): Carrier | null {
    design();
}

/** [lld] Spell the container around the name of its element. Empty for a fixed element, null for an element without a name. */
export function containerName(program: Program, carrier: Carrier, element: string): string {
    design();
}

/** [lld] The type of a field as its class or the alias of its record writes it. */
export function openField(program: Program, definitions: Definitions, type: TypeId, position: uint32): TypeId | null {
    design();
}

export function openArm(program: Program, definitions: Definitions, union: TypeId, arm: TypeId): TypeId | null {
    design();
}
