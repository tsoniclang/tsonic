/** [lld]
 * Owns: Native state for a source finalizer with more than one arrival.
 * Excludes: Selecting a continuation from the presence of an exception.
 */

import type { uint32, mut } from "@platform/core";
import type { FinalizeAt, Pending } from "@program/targets/control/events";
import type { Point } from "@core/bodies/structure";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";

/** [lld] For the matching FinalizeAt, retain the indicated payload in its typed home, set the exact entry selector, and exit the one-shot protection. Return false for native finalizers. An explicit transfer already installed its payload. A native failure enters through the handler and fills the same selected storage there. Never resave the occupant into itself. */
export function preserve(
    reading: Reading,
    frame: mut<Frame>,
    arrival: FinalizeAt,
    pending: Pending,
    failure: ExpressionId | null,
): boolean {
    design();
}
/** [lld] At normal finalizer completion read the innermost waiting transfer and first resume destination in the shared entry row. An overriding exit never reaches this instruction. */
export function restore(reading: Reading, frame: mut<Frame>, enter: Point, index: uint32): void {
    design();
}
