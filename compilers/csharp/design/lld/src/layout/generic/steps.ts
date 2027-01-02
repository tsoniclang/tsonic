/** [lld]
 * The last step of each function that returns a loan: from the input that lends to the place in it.
 * It is one struct with the positions that the body has found. Direct runs it at once, Kept stores it.
 * Form it from the projection of the returned place. Nothing that the body checks, looks up or changes is in
 * it, so it can run again and always reaches the place that the call found.
 * Two functions with the same projection have the same step.
 */
import { design } from "../../design.js";
import type { BodyId } from "@core/storage/key";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Requirements } from "@program/targets/needs/carry";
import type { Routines } from "./routines.js";

export class Steps {
    constructor(program: Program, requirements: Requirements, routines: Routines) {
        design();
    }
    /** [lld] The number of the step of this body, or null if its result is no loan with a parameter. */
    of(own: BodyId): uint32 | null {
        design();
    }
    count(): uint32 {
        design();
    }
}
