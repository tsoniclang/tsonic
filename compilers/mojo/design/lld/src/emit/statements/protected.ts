/** [lld] The selected order tells which loops have a continue. */
/** [lld]
 * Owns: The questions about a protected statement and its loop, and the arrival of its error.
 * Excludes: The writing of the bodies.
 */
import { design } from "../../../design.js";
import { type StatementRef, type BindingRef } from "@core/bodies/structure";
import { ReturnSlot, type Frame, CatchBoundary } from "../frame/frame.js";
import { type Reading } from "../frame/source.js";
import { Outcomes, type Event } from "@program/targets/control/events";
import { type Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import { Binding } from "../../tree/binding.js";

/** [lld] Whether every way out of the body that comes to the finalizer goes on behind it. */
export function oneWay(reading: Reading, finalizer: StatementRef, slot: ReturnSlot | null): boolean {
    design();
}

/** [lld] Whether the way with which the finalizer is entered comes to its end. */
export function comes(exit: Event, entered: Outcomes): boolean {
    design();
}

/** [lld] Puts the caught error into the home of the error name of the program. */
export function receiveError(
    reading: Reading,
    frame: mut<Frame>,
    error: BindingRef | null,
    name: Id<Binding> | null,
): void {
    design();
}

/** [lld] Whether a block answers with a value at its end. */
export function answers(reading: Reading): boolean {
    design();
}

/** [lld] The loop around a try whose exits still have failing ends of outer scopes to run, or null. */
export function catchBoundary(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    body: StatementRef,
    handler: StatementRef,
): CatchBoundary | null {
    design();
}

/** [lld] Whether a continue goes to this loop. */
export function continued(frame: Frame, loop: StatementRef): boolean {
    design();
}
