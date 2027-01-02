/** [lld]
 * The place that each function with a returned loan finds: the struct that the body returns, with the
 * positions and objects that it has found and the alternative that it chose. Its `Of` goes from the input
 * that lends to the place. Form it from the projection of the returned place. Nothing that the body checks,
 * looks up or changes is in it, so it can run again and always reaches the place that the call found.
 * A function that hands a loan on has the place of its callee as a field. Two functions with the same
 * projection have the same struct. A loan that can be absent has an alternative for it.
 */
import { design } from "../../design.js";
import type { BodyId } from "@core/storage/key";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Requirements } from "@program/targets/needs/carry";
import type { Routines } from "./routines.js";

export class Places {
    constructor(program: Program, requirements: Requirements, routines: Routines) {
        design();
    }
    /** [lld] The number of the place of this body, or null if its result is no loan with a parameter. */
    of(own: BodyId): uint32 | null {
        design();
    }
    count(): uint32 {
        design();
    }
}
