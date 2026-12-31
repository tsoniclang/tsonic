/** [lld]
 * Owns: Whether one operation can fail and whether it can complete, given the effects and what the walk asks for
 * Excludes: Reachability
 */

import { design } from "../../design.js";
import { Outcome } from "../../core/bodies/verified.js";
import { type Compute } from "../../core/operations/compute.js";
import type { Advance } from "../../core/operations/control.js";
import type { Operation } from "../../core/operations/operation.js";
import type { PlaceId } from "../../core/storage/place.js";
import { type Course } from "./course.js";

export const nowhere = new Outcome(false, false, false);
export const entered = new Outcome(true, false, false);

export function computeFails(operation: Compute): boolean {
    design();
}

export function readPlace(operation: Operation): PlaceId | null {
    design();
}

export function advanceOutcome(course: Course, operation: Advance): Outcome {
    design();
}

export function outcomeOf(course: Course, operation: Operation): Outcome {
    design();
}
