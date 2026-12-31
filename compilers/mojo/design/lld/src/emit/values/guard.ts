/** [lld]
 * Owns: Native state for a source finalizer with more than one arrival.
 * Excludes: Selecting a continuation from the presence of an exception.
 */

import { design } from "../../../design.js";
import type { ExpressionId } from "../frame/expression.js";
import type { NativeGroup } from "@program/targets/control/cleanup";
import { type Event, FinalizeAt, type Pending } from "@program/targets/control/events";
import { type uint32, type mut, is } from "@platform/core";
import type { StatementRef, Point } from "@core/bodies/structure";
import { FinalRoute, type Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { Sequence } from "@core/bodies/statements";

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

/** [lld] At normal finalizer completion read the innermost waiting transfer and first resume destination in the shared entry row. An overriding exit never reaches this instruction. */
export function restore(reading: Reading, frame: mut<Frame>, enter: Point, index: uint32): void {
    design();
}

/** [lld] Select the reachable fallthrough of the lexical finalizer. A local end can make resumesWaiting false while the enclosing native finally still has distinct work for each incoming exit. Allocate a selector only for multiple Cleanup.nativeGroups. Explicit steps retain their exact waiting context. The selector has no first value, because every way into the finalizer writes the number of its group. */
export function nativeSelector(
    reading: Reading,
    frame: mut<Frame>,
    boundary: StatementRef,
    target: StatementRef,
): FinalRoute | null {
    design();
}

/** [lld] Use only completed.entry on a resuming exit. For explicit steps use the current checked index. In a native suite, select groups by the supplied Waiting.entry values and emit the representative's remaining work once per group. Do not replace the pending transfer. Use the same membership predicate as a grouped replacement. Write the nonempty actions as one if and elif chain. Two independent tests hide mutual exclusion from Mojo and allow its definite initialization analysis to see a second move from a common owner. The group list covers the arrivals. Use the last arm as an unconditional else, keeping an empty action as a real alternative. A sole group runs directly. The native analysis must also see that a common end cannot be skipped. Record completed on each exact native group after rendering its action. On a non-resuming fallthrough each group follows its actual completed departure, including the arrival after local cleanup. Only resumesWaiting lets the native transfer alone resume the incoming exit. Use the same grouped departure writer as the intermediate points of this lexical finalizer. A resuming fallthrough emits only its cleanup before restore. */
export function finishWaiting(reading: Reading, frame: mut<Frame>, id: StatementRef, event: Event): void {
    design();
}

/** [lld] Read the innermost waiting reason at Sequence.enter. A return with explicitEnd needs an accessible home until its transfer survives the finalizer. */
export function holdsResult(reading: Reading, frame: Frame, target: StatementRef): boolean {
    design();
}

/** [lld] Whether nothing follows this finalizer, because it returns, throws or jumps on every way. */
export function alwaysLeaves(reading: Reading, target: StatementRef): boolean {
    design();
}

/** [lld] Whether a return, or with `returned` false a failure, of the protected body waits for this finalizer. */
export function waitsFor(reading: Reading, target: StatementRef, returned: boolean): boolean {
    design();
}

/** [lld] Reserve each pending payload at the boundary before either suite is written. Include a single row when an ordinary result can be displaced. */
export function reserveWaiting(frame: mut<Frame>, event: Event): void {
    design();
}

/** [lld] Select a shared native group by the original rows' innermost Waiting.entry. Use one-based native tags, with zero reserved for no arrival. */
export function inGroup(frame: mut<Frame>, event: Event, group: NativeGroup, selector: ExpressionId): ExpressionId {
    design();
}

/** [lld] Resume one checked pending transfer after the common synchronous suite. Use the same selector as preserve. Omit empty local continuations. */
export function restoreSelected(reading: Reading, frame: mut<Frame>, enter: Event, selector: ExpressionId): void {
    design();
}

/** [lld] Record each incoming selector before a native transfer through nested finalizers. Use the supplied FinalizeAt.context to read that exact entry's Waiting.resume. Follow only a named enclosing FinalizeAt. A new transfer during cleanup writes its own selectors. */
function selectNative(reading: Reading, frame: mut<Frame>, arrival: FinalizeAt): void {
    design();
}
