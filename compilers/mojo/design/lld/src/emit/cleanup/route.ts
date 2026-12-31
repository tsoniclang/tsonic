/** [lld] After routing an outward transfer to its final boundary, write its local advance just before the native continue. A break never advances. */
/** [lld]
 * Owns: The way of an exit: what stands between it and its target, the arrival, and the groups of exits that share one way.
 * Data and work: A closing departure with an error payload propagates that failure to the closer. Only a close
 *   without an error ends the step normally.
 * Excludes: The ends on the way, which entries owns.
 */

import type { TypeId } from "@types/rows/type-rows";
import { design } from "../../../design.js";
import type { StatementRef } from "@core/bodies/structure";
import type { ImplicitlyCopyable, uint32, mut } from "@platform/core";
import type { Signal } from "@program/targets/control/bodies";
import type { NativeGroup } from "@program/targets/control/cleanup";
import { FinalizeAt } from "@program/targets/control/events";
import type { Event, Departure, Pending, Arrival } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import { LoopBoundary } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { EntryKey } from "@program/targets/control/events";
import { DeferredExit } from "../frame/frame.js";

/** [lld] Own the prepared operands of one replacement across both successful and failing ends. The destination determines how to install. A native variable or direct field has Mojo initialization tracking, including an out receiver during construction. A take through a pointer or another untracked projection instead requires fillplace. Never decide this from the incoming type. Nested cleanup gets its own installation. */
export class Installation implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly value: ExpressionId;
    readonly pointer: uint32 | null;
    readonly empty: boolean;
    // A planned optional that no old end on this path has consumed yet.
    readonly optional: TypeId | null;
    constructor(
        place: ExpressionId,
        value: ExpressionId,
        pointer: uint32 | null,
        empty: boolean,
        optional: TypeId | null,
    ) {
        this.place = place;
        this.value = value;
        this.pointer = pointer;
        this.empty = empty;
        this.optional = optional;
    }
}

/** [lld] One outcome that several native routes share. `resumes` says that its path enters the cleanup of the body that waited. */
export class GroupedOutcome implements ImplicitlyCopyable {
    readonly signal: Signal;
    readonly failure: ExpressionId | null;
    readonly resumes: boolean;
    constructor(signal: Signal, failure: ExpressionId | null, resumes: boolean) {
        design();
    }
}

/** [lld] Delegate PassOn and native handlers directly. For other transfers use Cleanup.first on the selected key. Only arrival or a terminal ordered end already covered by the enclosing native protection needs no local instructions. An explicit finalizer route must receive its context even on an otherwise empty transfer. A pending native selector must be assigned on the matching failure edge, even if the edge has no earlier cleanup. Keep the edge explicit while a surrounding selector can be reached via Waiting.resume. */
export function passThrough(reading: Reading, frame: Frame, departure: Departure): boolean {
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

/** [lld] HLD 03 Jumps across loops. Start one lexical boundary for each native loop and traversal. Keep its statements together while emitting the body. */
export function openLoop(frame: mut<Frame>, loop: StatementRef): void {
    design();
}

/** [lld] Assign the already selected scalar and leave its single-pass native boundary if present. Outside a delayed return, emit the native return. */
export function returnScalar(frame: mut<Frame>, value: ExpressionId): void {
    design();
}

/** [lld] Deliver the surviving transfer to its named continuation, handler, finalizer or Finish. For ReturnResult arriving at FinalizeAt with a pendingReturn destination, assign the surviving scalar there instead of emitting an early native return. An installation already executed cannot recur here. Use the same native forwarding operation after a nested protected suite. Give a matching FinalizeAt to preserve before performing the eventual return, raise or loop jump. Take the held result or failure at its final destination. An intermediate finalizer retains its payload. */
export function arrive(
    reading: Reading,
    frame: mut<Frame>,
    arrival: Arrival,
    pending: Pending,
    failure: ExpressionId | null,
): void {
    design();
}

/** [lld] Whether an exit of the protected body `[inner, end)` has an end outside of it that can fail. Only then does the `try` need a CatchBoundary. */
export function crossesHandler(reading: Reading, inner: uint32, end: uint32): boolean {
    design();
}

/** [lld] Select a shared native group by the original rows' innermost Waiting.entry. Use one-based native tags, with zero reserved for no arrival. */
export function inGroup(frame: mut<Frame>, event: Event, group: NativeGroup, selector: ExpressionId): ExpressionId {
    design();
}

/** [lld] For the matching FinalizeAt, retain the indicated payload in its typed home, set the exact entry selector, and exit the one-shot protection. Return false for native finalizers. An explicit transfer already installed its payload. A native failure enters through the handler and fills the same selected storage there. Never resave the occupant into itself. At a matching native route, set the checked FinalizeAt.context and leave the actual transfer to Mojo. Use the selected Sequence.enter context for the waiting home. An explicit failure or a caught native failure can have an incoming binding distinct from Waiting.pending.payload. Transfer the incoming value once across that boundary, including a guarded source. Leave an already installed matching payload in place. */
export function preserve(
    reading: Reading,
    frame: mut<Frame>,
    arrival: FinalizeAt,
    pending: Pending,
    failure: ExpressionId | null,
): boolean {
    design();
}

/** [lld] Record each incoming selector before a native transfer through nested finalizers. Use the supplied FinalizeAt.context to read that exact entry's Waiting.resume. Follow only a named enclosing FinalizeAt. A new error or suspension during cleanup writes its own selectors. A return, break or continue cannot leave a finalizer. */
function selectNative(reading: Reading, frame: mut<Frame>, arrival: FinalizeAt): void {
    design();
}

/** [lld] Package a task with no possible suspension. Use the closed result type and body dispatch number. A void result carries the native empty value. A thrown Failure is the task answer after all selected local cleanup. */
export function eagerAnswer(frame: mut<Frame>, result: ExpressionId | null, failed: boolean): ExpressionId {
    design();
}

/** [lld] Complete the active native task or traversal step once. A terminal departure owns its return. Pass an owned result to Base.completed. A successful void task publishes None in Base[NoneType] so received can take its answer. Only a close or an exhausted producer returns the empty terminal signal. Share the return after any conditional registration that has the same continuation on both edges. */
export function finishStep(frame: mut<Frame>, item: ExpressionId | null, closing: boolean): void {
    design();
}

/** [lld] The rest of an exit behind the native route, or null if the exit ends inside of it. The loop of a protected statement carries the exit to its own end first. */
export function beyond(reading: Reading, frame: Frame, start: EntryKey): EntryKey | null {
    design();
}

/** [lld] Records the rest of an exit with its number in the innermost boundary and leaves the loop of that boundary. */
export function defer(frame: mut<Frame>, exit: DeferredExit): void {
    design();
}

/** [lld] The groups that share one native outcome of an event, or null for a single one. */
export function grouped(reading: Reading, frame: Frame, event: Event): boolean {
    design();
}

/** [lld] The rest of an exit that crosses the boundary of a catching loop. */
export function outside(reading: Reading, frame: Frame, exit: Departure): EntryKey | null {
    design();
}
