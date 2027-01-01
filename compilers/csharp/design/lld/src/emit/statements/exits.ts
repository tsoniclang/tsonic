import { design } from "../../../design.js";
import { type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Departure, type Use, type Event } from "@program/targets/control/events";
import { Reader } from "../../tree/statement.js";
import {
    ReturnValue,
    type ThrowValue,
    type BreakLoop,
    type ContinueLoop,
    type CloseBody,
} from "@core/bodies/statements";
import type { BindingRef, StatementRef } from "@core/bodies/structure";

/** [lld] Sample the entry before applying its own changes and use the selected cleanup start once. Keep a displaced payload live until its residual end. */
export function depart(frame: mut<Frame>, source: Source, departure: Departure): void {
    design();
}

/** [lld] Write the surviving return, jump, exception, handler, finally or close at its supplied destination. Arrival never repeats an installation. Read pending and arrival on the same Departure passed to enterCleanup. */
export function arrive(frame: mut<Frame>, transfer: Departure): void {
    design();
}

/** [lld] Run the optional return installation before Leave. Preserve the evaluated payload across all cleanup groups. For an owned return entering a native finalizer with a physical or authored end, mark its home conditional and install the payload there once before cleanup. Use the ordinary declaration and installation rules for this home, including a backing cell if required. Emit the selected cleanup prefix and return the surviving expression for the CLR transfer. */
export function leaving(
    frame: mut<Frame>,
    source: Source,
    node: ReturnValue<Use> | ThrowValue<Use> | BreakLoop | ContinueLoop | CloseBody,
    payload: uint32 | null,
    mode: string,
): uint32 | null {
    design();
}

/**
 * [lld] Name the binding that owns the returned value while the owners of the body end. A return of an owned value
 * names it as the payload of its Departure. An end that fails then releases the value: the cleanup selected for that
 * failure ends this binding, so the writer adds no catch of its own. Null for a loan, for a transfer to a finalizer
 * (leaving installs that payload in its conditional home). Other departures keep their own local even when a sibling reserves this binding.
 */
function resultBinding(event: Event, mode: string): BindingRef | null {
    design();
}

/**
 * [lld] Store the returned value before the first end that is written after it. With a binding from resultBinding the
 * value goes into the local of this departure. leaving takes that local with Frame.departureLocal before it writes the
 * groups, and gives the binding its former home back after the last group. Without a binding, and for a loan, the value
 * stays in an unnamed held local that no cleanup releases. A return without any written end keeps its expression in place.
 */
function holdResult(frame: mut<Frame>, local: uint32 | null, value: uint32, mode: string): uint32 {
    design();
}

/** [lld] Resolve the innermost break or continue and name only a transfer intercepted by another construct. Emit the transfer at its use. A nonlocal C# break jumps to a label after the destination loop. Keep a continue linked to the loop block until its step is placed. A nonlocal continue requires the explicit step or trailing test label. Forward a crossing through an enclosing local reader first. */
export function loopExit(frame: mut<Frame>, source: Source, loop: StatementRef, breaking: boolean): void {
    design();
}

/** [lld] On resumesWaiting complete only local cleanup and carry selectors to later finalizers. Otherwise send each native group to its completed destination or implicit exit. Emit an implicit terminal return or yield break only at the root. A root end without any signal has nothing to release, but a task still returns its empty result there. */
export function writeFallthrough(frame: mut<Frame>, source: Source, id: StatementRef, event: Event): void {
    design();
}

/** [lld] Reserve one fresh integer selector and the lexical loop boundary of a protected local iterator. */
export function openReader(frame: mut<Frame>): void {
    design();
}

/** [lld] Forward each selected outer exit after disposal. A transfer can cross another reader, so emit it in the enclosing scope. Reserve fresh C# identifiers for the local function, cursor and test. */
export function closeReader(frame: mut<Frame>, source: Source): Reader {
    design();
}

/** [lld] Only a required jump gets a label. Read the spelling from the selected target, including after crossing a reader. Give the second destination of the same loop a distinct name. */
function loopName(frame: mut<Frame>, source: Source, loop: StatementRef, fallback: string): string {
    design();
}
