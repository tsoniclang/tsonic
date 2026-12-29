/** [lld] Project actual delivery and ordinary loss of owned payloads in the original context. */
import { design } from "../../../design.js";
import type { TaskFields } from "../selection/task-fields.js";
import type { TaskLoss } from "./bodies.js";
import type { StartId } from "../../../core/bodies/release.js";
import type { Point } from "../../../core/bodies/structure.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Observations } from "./observations.js";

/** [lld] Index delivered payloads by their original starts in a single body. */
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

/** [lld]
 * Inspect possible ordinary starts and their ordered work. Ignore unproved
 * guards, partial remainders, closing and raising. Include a displaced owned
 * result. Preserve the losing operation site and the unique task creation or
 * mandatory field declaration, including a related site from a different module.
 */
export function taskLoss(view: Observations, fields: TaskFields): TaskLoss | null {
    design();
}
