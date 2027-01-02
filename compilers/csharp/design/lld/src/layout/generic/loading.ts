/** [lld]
 * What the structs of a program have to give up because .NET refuses structs that reach each other. The rule
 * and its links are in design/hld/01c-generic-classes.md, "Physical dependencies and loading cycles".
 * Build the links of all closed types once for each round and find the groups with a linear walk (Tarjan).
 * A round first omits every parameter without storage whose argument is a link inside a group. If there is
 * none, it boxes one struct for each group. Stop when a round finds no group that a step can take apart. A group
 * with inline links only is the recursion that layout/size.ts measures and cuts.
 * Read fields, alternatives and arguments of the program only. Never a name.
 */
import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import type { TypeId } from "@types/rows/type-rows";

export class Limits {
    constructor(program: Program, definitions: Definitions, requirements: Requirements) {
        design();
    }

    /** [lld] Whether the struct of this declaration is written without the parameter. */
    omits(declaration: uint32, position: uint32): boolean {
        design();
    }

    /** [lld] Whether this closed type is stored in a box. The same for all applications of a declaration, and for a union with and without null. */
    boxed(type: TypeId): boolean {
        design();
    }
}
