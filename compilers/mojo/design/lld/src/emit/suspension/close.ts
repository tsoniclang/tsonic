/** [lld]
 * Owns: Unopened and paused close with a single owner.
 * Excludes: Guessing outstanding work or synthesizing a generator slot.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption } from "@program/targets/control/events";

/** [lld] Follow the closed outcome at the initial point in its selected context without starting the producer. Consume only owned inputs still present. */
export function closeUnopened(reading: Reading, frame: mut<Frame>, initial: Suspension): void {
    design();
}

/** [lld] Invalidate before detaching, close the held child and follow closed at this event in the saved context. Apply EndOffer only when held. */
export function closePaused(reading: Reading, frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    design();
}
