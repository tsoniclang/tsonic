import { design } from "../../design.js";
import { Outcome } from "../../core/bodies/verified.js";
import { type Compute } from "../../core/operations/compute.js";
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
export function outcomeOf(course: Course, operation: Operation): Outcome {
    design();
}
