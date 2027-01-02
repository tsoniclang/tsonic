/** [lld]
 * Layout questions about a type with parameters. The tables of the layout are filled for closed types only.
 * A parameter answers by its declaration, a class by its own fields and arguments, and every other type by its parts. They are filled once, as a fixed point over the types.
 * So the answer is one for all applications, and a body never asks which application it was read from.
 */
import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Requirements } from "@program/targets/needs/carry";
import type { TypeId } from "@types/rows/type-rows";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { owned, uint32 } from "@platform/core";
import type { Selection } from "@program/targets/publication/select";
import type { Releasing } from "../release.js";
import type { Fields } from "./fields.js";

/** [lld] What the program says about its closed types. */
export class Closed {
    constructor(reads: owned<Uint32Vector>, changes: owned<Uint32Vector>, releasing: Releasing, selection: Selection) {
        design();
    }
    bits(type: TypeId): uint32 {
        design();
    }
}

export class Open {
    constructor(program: Program, fields: Fields, requirements: Requirements, closed: Closed) {
        design();
    }
    /** [lld] Whether the type names the origin of a read loan. A bare parameter does not: its argument carries its own origins. */
    reads(type: TypeId): boolean {
        design();
    }
    changes(type: TypeId): boolean {
        design();
    }
    /** [lld] Whether Mojo may not end the value by itself. True for a parameter unless its declaration admits only values that Mojo can copy by their bits. */
    requiresPlan(type: TypeId): boolean {
        design();
    }
    /** [lld] Whether an end of the value can fail, by the declared contract of its End need. */
    throws(type: TypeId): boolean {
        design();
    }
    /** [lld] Whether an end of the value can use the executor, by the same contract. */
    executor(type: TypeId): boolean {
        design();
    }
}
