import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { Releasing } from "@program/targets/releasing";
import type { TypeId } from "@types/rows/type-rows";

export class Suppliers {
    /** [lld] Mark each consuming function type that a repeatable environment with a release duty, or a value from outside of the program, can supply. */
    constructor(program: Program, selection: Selection, releasing: Releasing) {
        design();
    }

    /** [lld] Whether a call that consumes a value of this type has to end the environment after the body. */
    ends(type: TypeId): boolean {
        design();
    }
}
