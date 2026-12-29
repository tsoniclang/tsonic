/** [lld]
 * Owns: Mojo transfers out of lexical constructs and through a saved finalizer.
 * Excludes: Replaying guard changes or pending work on arrival.
 */

import type { LoopBoundary, Frame } from "../frame/frame.js";
import type { uint32, mut } from "@platform/core";
import type { EntryKey, Departure, Pending, Arrival, Outcome } from "@program/targets/control/events";
import type { Installation } from "../statements/stores.js";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { Point, StatementRef } from "@core/bodies/structure";
import type { Handler } from "../../tree/statement.js";
import type { ExpressionId } from "../frame/expression.js";

/** [lld] Save the pending payload and destination. Pass the full departure to enterCleanup before applying any changes. Keep the enclosing context across a caught failure. */
export function depart(
    reading: Reading,
    frame: mut<Frame>,
    exit: Departure,
    installation: Installation | null,
    failure: ExpressionId | null,
): void {
    design();
}

/** [lld] Deliver the surviving transfer to its named continuation, handler, finalizer or Finish. For ReturnResult arriving at FinalizeAt with a pendingReturn destination, assign the surviving scalar there instead of emitting an early native return. An installation already executed cannot recur here. Use the same native forwarding operation after a nested protected suite. */
export function arrive(
    reading: Reading,
    frame: mut<Frame>,
    arrival: Arrival,
    pending: Pending,
    failure: ExpressionId | null,
): void {
    design();
}

/** [lld] Read Entry.failure directly. PassOn needs no native handler. The enclosing native try owns Handler when no entry changes intervene. EnterCleanup owns the precise first entry. Ordinary completions have no local work along a chain of empty entries or an ordered root already delegated to the native scope or active frame driver. For EnterCleanup start at its selected entry and require the same empty or delegated chain through arrival. Exclude changes, sampling and installation. Return a borrowed result in the holding required by its declared output mode. */
export function passThrough(reading: Reading, frame: Frame, departure: Departure): boolean {
    design();
}

/** [lld] Enter the named departure of a path outcome. */
export function follow(reading: Reading, frame: mut<Frame>, edge: Outcome | null): void {
    design();
}

/** [lld] Follow the selected normal edge in this context. Only the projected entry may change a guard. Apply this rule on returns, replacements and sequence fallthrough too. */
export function complete(reading: Reading, frame: mut<Frame>, point: Point): void {
    design();
}

/** [lld] Materialize a pending return value before changing guards or entering any cleanup that can observe or release its operands. A direct return without intervening work needs no temporary. */
export function leaving(reading: Reading, frame: mut<Frame>, id: StatementRef, value: ExpressionId | null): boolean {
    design();
}

/** [lld] Use the native handler binding for the active failure through cleanup and arrival. Nested handlers restore the enclosing error on exit. Pass the lexical error operand through depart to arrive. The shared payload identity may recur at a deeper handler and must never overwrite a lexical error name. Use the supplied payload for an authored raise outside a generated handler. */
export function onFailure(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure,
    installation: Installation | null,
): Handler {
    design();
}

/** [lld] Retain the success value across the handler for this call only. Use CallSignature.content on direct and slot calls, the callable result binding on indirect calls and the shared projection for a machine operation. The latter carries its carrier type, which is not a callable signature. */
export function callResult(
    reading: Reading,
    frame: mut<Frame>,
    point: Point,
    value: ExpressionId | null,
    fails: boolean,
): ExpressionId | null {
    design();
}

/** [lld] Emit the supplied bound or fault policy at its event. For a MeasuredLength, use the evaluated base once at length.at. Save its count into length.binding and supply that same length to the host or device. A Proven bound needs no measurement. */
export function checkAt(reading: Reading, frame: mut<Frame>, point: Point, base: ExpressionId): ExpressionId | null {
    design();
}

/** [lld] Follow an Entry.success chain through arrival. NoWork with no installation, changes or samples is transparent even when shared uses a separate empty terminal key. OrderedStart is transparent only for the root whose native protection is already in effect. Use the same criterion on redirected failures and normal residuals. */
export function directEntries(reading: Reading, frame: Frame, first: EntryKey): boolean {
    design();
}

/** [lld] HLD 03 Jumps across loops. Start one lexical boundary for each native loop and traversal. Keep its statements together while emitting the body. */
export function openLoop(frame: mut<Frame>, loop: StatementRef): void {
    design();
}

/** [lld] Assign one signal per distinct selected destination and jump kind. Reuse that signal for every such edge crossing this same boundary. */
function signalFor(boundary: mut<LoopBoundary>, loop: StatementRef, again: boolean): uint32 {
    design();
}

/** [lld] Once the selected departure has run, issue an ordinary jump at its own loop. Otherwise set the current boundary’s signal and break the innermost native loop. A local superseding jump clears an outstanding crossing. */
export function loopJump(frame: mut<Frame>, loop: StatementRef, again: boolean): void {
    design();
}

/** [lld] Declare a needed signal locally before the loop. After the loop and its native finalizers, forward a selected crossing to the next enclosing loop before local onBreak work. Do not replay the departure or create a new target. */
export function finishLoop(frame: mut<Frame>): void {
    design();
}

/** [lld] Assign the already selected scalar and leave its single-pass native boundary if present. Outside a delayed return, emit the native return. */
export function returnScalar(frame: mut<Frame>, value: ExpressionId): void {
    design();
}
