import { design } from "../../../design.js";
import { type Frame, FinalizerJoin } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Departure, type Use, type Event, type Waiting } from "@program/targets/control/events";
import { Reader } from "../../tree/statement.js";
import {
    ReturnValue,
    type ThrowValue,
    type BreakLoop,
    type ContinueLoop,
    type CloseBody,
} from "@core/bodies/statements";
import type { ImplicitlyCopyable } from "@platform/core";
import type { BindingRef, StatementRef } from "@core/bodies/structure";

/** [lld] Sample the entry before applying its own changes and use the selected cleanup start once. Keep a displaced payload live until its residual end. */
export function depart(frame: mut<Frame>, source: Source, departure: Departure): void {
    design();
}

/** [lld] Write the surviving return, jump, exception, handler, finally or close at its supplied destination. Arrival never repeats an installation. Read pending and arrival on the same Departure passed to enterCleanup. */
export function arrive(frame: mut<Frame>, source: Source, transfer: Departure): void {
    design();
}

/** [lld] Apply the reachable Install of the pending payload before its Leave. Emit the selected events as a native prefix after saving the payload, so an error in a finalizer replacing the pending result can release the original result. Preserve the payload before work. A selected FinalizeAt entering an explicit yielding join routes there instead of emitting the original CLR jump. A throw still enters through the CLR fault handler. Preserve one payload across the selected native groups. Each group follows its own destination, including the selector and saved result of an outer join. When a native finalizer has reserved this result, assign its payload exactly once before the guards. Return that same local. After the first FinalizeAt, continue through the supplied ordered continuation up to the first active join. Intervening native finally blocks execute on the jump. Install the pending value before leaving the inner try. The supplied departure node names leave. For ReturnValue run its optional install first. No phase search or second departure on arrival. */
export function leaving(
    frame: mut<Frame>,
    source: Source,
    node: ReturnValue<Use> | ThrowValue<Use> | BreakLoop | ContinueLoop | CloseBody,
    payload: uint32 | null,
    mode: string,
): WrittenExit {
    design();
}

/**
 * [lld] Name the binding that owns the returned value while the owners of the body end. A return of an owned value
 * names it as the payload of its Departure. An end that fails then releases the value: the cleanup selected for that
 * failure ends this binding, so the writer adds no catch of its own. Null for a loan, for a transfer to a finalizer
 * (openJoin and reservePending own that storage) and for a payload that an enclosing join has already reserved.
 */
function resultBinding(frame: Frame, event: Event, mode: string): BindingRef | null {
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

/** [lld] Distinguish an emitted transfer from a void transfer still owed by the caller. */
export class WrittenExit implements ImplicitlyCopyable {
    readonly value: uint32 | null;
    readonly redirected: boolean;
    constructor(value: uint32 | null, redirected: boolean) {
        design();
    }
}

/** [lld] Read Sequence.enter contexts. Allocate a selector only for multiple incoming transfers. Preserve typed return storage by the exact pending binding, reusing an enclosing live home. */
export function openJoin(frame: mut<Frame>, last: StatementRef, entry: Event): void {
    design();
}

/** [lld] Read the innermost waiting transfer from the exact entry index. No matching of payloads or destinations. */
export function waiting(entry: Event, index: uint32): borrow<Waiting, entry> {
    design();
}

/** [lld] Emit the surviving transfers under the saved selector. Normal resumes at Protected.after. A replaced transfer is never dispatched. */
export function finishJoin(
    frame: mut<Frame>,
    source: Source,
    join: FinalizerJoin,
    entry: Event,
    fault: uint32 | null,
): void {
    design();
}

/** [lld] Forward nested entries by their own FinalizeAt.context or issue the native surviving exit. Typed returns and fault delivery use the original homes. Resume an iterator return as yield break, including a return routed through an offering finalizer. Search the supplied resume destinations in order for the next active explicit join. A native finally before it is crossed by the same CLR transfer. */
function resumeWaiting(frame: mut<Frame>, source: Source, pending: Waiting, fault: uint32 | null): void {
    design();
}

/** [lld] Resolve the innermost break or continue and name only a transfer intercepted by another construct. Emit the transfer at its use. A nonlocal C# break jumps to a label after the destination loop. A nonlocal continue jumps to the step or trailing test. Forward a crossing through an enclosing local reader first. */
export function loopExit(frame: mut<Frame>, loop: StatementRef, breaking: boolean): void {
    design();
}

/** [lld] On resumesWaiting complete only local cleanup and carry selectors to later finalizers. Otherwise send each native group to its completed destination or implicit exit. Emit an implicit terminal return or yield break only at the root. A root end without any signal has nothing to release, but a task still returns its empty result there. */
export function writeFallthrough(frame: mut<Frame>, source: Source, id: StatementRef, event: Event): void {
    design();
}

/** [lld] Declare the owned payload of a pending return with a physical or authored end before entering a native protected region. Share storage with an enclosing join. */
export function reservePending(frame: mut<Frame>, source: Source, last: StatementRef): void {
    design();
}

/** [lld] Reserve one fresh integer selector and the lexical loop and join boundaries of a protected local iterator. */
export function openReader(frame: mut<Frame>): void {
    design();
}

/** [lld] Forward each selected outer exit after disposal. A transfer can cross another reader, so emit it in the enclosing scope. Reserve fresh C# identifiers for the local function, cursor and test. */
export function closeReader(frame: mut<Frame>): Reader {
    design();
}
