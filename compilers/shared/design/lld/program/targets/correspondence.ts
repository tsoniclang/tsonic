/** [lld]
 * Owns: The correspondence of positions, pending transfers and arrivals between two bodies of one template.
 * Excludes: The cleanup, which follows from the types, and the types themselves, which comparison.ts reads.
 */
import { design } from "../../design.js";
import type { BindingRef, Point } from "../../core/bodies/structure.js";
import type { List } from "../../platform/list.js";
import type { Arrival, Pending } from "./control/events.js";

/** [lld] Compare local positions only within a proven correspondence between two instances of one template. */
export function binding(a: BindingRef | null, b: BindingRef | null): boolean {
    design();
}
export function points(a: Point | null, b: Point | null): boolean {
    design();
}

/** [lld] The reason of a transfer, its payload and the mode of the payload. */
export function samePending(a: Pending, b: Pending): boolean {
    design();
}

/** [lld] A handler, a finalizer, a point or the end of the body at the same position. */
export function sameArrival(a: Arrival, b: Arrival): boolean {
    design();
}
export function sameArrivals(a: List<Arrival>, b: List<Arrival>): boolean {
    design();
}
export function samePoints(a: List<Point>, b: List<Point>): boolean {
    design();
}
