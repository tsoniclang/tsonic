/** [lld] Bind actual delivery to the exact departure in its original context. */
import { design } from "../../../design.js";
import type { StartId } from "../../../core/bodies/release.js";
import type { Point } from "../../../core/bodies/structure.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Observations } from "./observations.js";

export class Deliveries {
    /** [lld]
     * Index the possible continuations of saved returns once. A saved return
     * is delivered only if a continuation reaches Caller with its own payload.
     * Displacement, failed ends and close cannot deliver that pending return.
     */
    constructor(view: Observations) {
        design();
    }

    /** [lld]
     * For the given start at the proof point return the type delivered by a
     * return, successful provider task call, wait or offer. A different exit
     * from that same operation cannot borrow this answer. Return null when
     * the start cannot deliver a value.
     */
    at(view: Observations, point: Point, start: StartId): TypeId | null {
        design();
    }
}
