/** [lld]
 * Layout questions about a type with parameters. The tables of the layout are filled for closed types only.
 * A parameter answers as the widest type of its range, a class by its declaration, and every other type by its parts.
 * So the answer is one for all applications, and a body never asks which application it was read from.
 */
import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout.js";

export class Open {
    constructor(program: Program, layout: Layout, source: Definitions, requirements: Requirements) {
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
    /** [lld] Whether a copy needs no call: a number, a flag, a pointer, or a parameter that admits nothing else. */
    plain(type: TypeId): boolean {
        design();
    }
}
