import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Carrier } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { design } from "../../design.js";

/** [lld] The generic declaration that a type applies, with one argument for each of its parameters. The declaration is a class or the alias of a record. */
export class Application {
    readonly declaration: uint32;
    readonly actuals: TypeId[];
    constructor(declaration: uint32, actuals: owned<TypeId[]>) {
        design();
    }
}

/** [lld] The application of a class or of a record with a generic alias, open or closed. Null for every other type. */
export function applicationOf(program: Program, definitions: Definitions, type: TypeId): Application | null {
    design();
}

/** [lld] The native container around an element: Block<Row<K, V>>. Null for an atomic word, whose form depends on the closed element. */
export function container(program: Program, type: TypeId | null): Carrier | null {
    design();
}

/** [lld] Spell the container around the name of its element. Empty for a fixed element, null for an element without a name. */
export function containerName(program: Program, carrier: Carrier, element: string | null): string | null {
    design();
}

/** [lld] The type of a field as its class or the alias of its record writes it. */
export function openField(program: Program, definitions: Definitions, type: TypeId, position: uint32): TypeId | null {
    design();
}
