/** [lld]
 * Owns: Native state for a source finalizer with more than one arrival.
 * Excludes: Selecting a continuation from the presence of an exception.
 */

import type { StatementRef, Point } from "@core/bodies/structure";
import type { Event, FinalizeAt, Pending } from "@program/targets/control/events";
import type { FinalRoute, Frame } from "../frame/frame.js";
import type { uint32, mut } from "@platform/core";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { ExpressionId } from "../frame/expression.js";

/** [lld] For the matching FinalizeAt, retain the indicated payload in its typed home, set the exact entry selector, and exit the one-shot protection. Return false for native finalizers. An explicit transfer already installed its payload. A native failure enters through the handler and fills the same selected storage there. Never resave the occupant into itself. At a matching native route, set the checked FinalizeAt.context and leave the actual transfer to Mojo. */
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

/** [lld] Select the resuming fallthrough of the lexical finalizer. Allocate a selector only for multiple Cleanup.nativeGroups. Explicit steps retain their exact waiting context. */
export function nativeSelector(
    reading: Reading,
    frame: mut<Frame>,
    boundary: StatementRef,
    target: StatementRef,
): FinalRoute | null {
    design();
}

/** [lld] Use only completed.entry on a resuming exit. For explicit steps use the current checked index. In a native suite, select groups by the supplied Waiting.entry values and emit the representative's remaining work once per group. Do not replace the pending transfer. */
export function finishWaiting(reading: Reading, frame: mut<Frame>, id: StatementRef, event: Event): void {
    design();
}

/** [lld] Record each incoming selector before a native transfer through nested finalizers. Use the supplied FinalizeAt.context to read that exact entry's Waiting.resume. Follow only a named enclosing FinalizeAt. A new transfer during cleanup writes its own selectors. */
function selectNative(reading: Reading, frame: mut<Frame>, arrival: FinalizeAt): void {
    design();
}
