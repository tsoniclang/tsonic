import type { ImplicitlyCopyable } from "@platform/core";
import type { Reader } from "../../tree/statement.js";
import { design } from "../../../design.js";
import type { StatementRef } from "@core/bodies/structure";
import type { Protected, ReturnValue, ThrowValue, BreakLoop, ContinueLoop, CloseBody } from "@core/bodies/statements";
import type { Use, Event, FinalizeAt, Waiting } from "@program/targets/control/events";
import type { Frame, FinalizerJoin, ReaderExit } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Departure } from "@program/targets/control/events";

/** [lld] Sample the entry before applying its own changes and use the selected cleanup start once. Keep a displaced payload live until its residual end. */
export function depart(frame: mut<Frame>, source: Source, departure: Departure): void {
    design();
}

/** [lld] Write the surviving return, jump, exception, handler, finally or close at its supplied destination. Arrival never repeats an installation. Read pending and arrival on the same Departure passed to enterCleanup. */
export function arrive(frame: mut<Frame>, source: Source, transfer: Departure): void {
    design();
}

/** [lld] Apply the reachable Install of the pending payload before its Leave. Emit the selected events as a native prefix after saving the payload, so a replacing finalizer can release the original result. Preserve the payload before work. A selected FinalizeAt entering an explicit join routes there instead of emitting the original CLR jump. A throw still enters through the CLR fault handler. Preserve one payload across the selected native groups. Each group follows its own destination, including the selector and saved result of an outer join. When a native finalizer has reserved this result, assign its payload exactly once before the guards. Return that same local. After the first FinalizeAt, continue through the supplied ordered continuation up to the first active join. Intervening native finally blocks execute on the jump. Install the pending value before leaving the inner try. The supplied departure node names leave. For ReturnValue run its optional install first. No phase search or second departure on arrival. */
export function leaving(
    frame: mut<Frame>,
    source: Source,
    node: ReturnValue<Use> | ThrowValue<Use> | BreakLoop | ContinueLoop | CloseBody,
    payload: uint32 | null,
    mode: string,
): WrittenExit {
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

/** [lld] Keep protected execution and any handler inside the join. Leave it before writing the finalizer, so a replacing transfer reaches the outer join. Run the surviving continuation only on finalizer fallthrough. Push the finalizer identity only while writing its child, then restore the enclosing finalizer. */
export function overriding(frame: mut<Frame>, source: Source, node: Protected, last: StatementRef): void {
    design();
}

/** [lld] Read Sequence.enter contexts. Allocate a selector only for multiple incoming transfers. Preserve typed return storage by the exact pending binding, reusing an enclosing live home. */
function openJoin(frame: mut<Frame>, last: StatementRef, entry: Event): void {
    design();
}

/** [lld] An entering direct transfer saves the payload before cleanup and records FinalizeAt.context before leaving the protected block. The normal entry needs no jump. */
export function redirect(
    frame: mut<Frame>,
    destination: FinalizeAt,
    payload: uint32 | null,
    result: uint32 | null,
    prefix: uint32 | null,
): boolean {
    design();
}

/** [lld] Keep the original source handler inside the outer fault boundary. Preserve the escaping Fault itself when a raise can enter this finalizer. Use a local reader around a yielding protected prefix when a pending failure has to be caught for the finalizer. Preserve a fault thrown by the handler as well. */
function protectedBody(frame: mut<Frame>, source: Source, node: Protected, entry: Event): uint32 | null {
    design();
}

/** [lld] Read the innermost waiting transfer from the exact entry index. No matching of payloads or destinations. */
function waiting(entry: Event, index: uint32): borrow<Waiting, entry> {
    design();
}

/** [lld] Emit the surviving transfers under the saved selector. Normal resumes at Protected.after. A replaced transfer is never dispatched. */
function finishJoin(frame: mut<Frame>, source: Source, join: FinalizerJoin, entry: Event, fault: uint32 | null): void {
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

/** [lld] Write the lexical native finalizer once. If emission needed a selector, initialize it outside the protected body and let each incoming FinalizeAt set it. Keep the ordinary CLR pending transfer. Push the finalizer identity only while writing its child, then restore the enclosing finalizer. A pending owned result with a duty may be displaced by a failing native finally. Reserve its supplied payload home before the protected region so cleanup can name it. */
export function nativeFinally(frame: mut<Frame>, source: Source, last: StatementRef): uint32 {
    design();
}

/** [lld] For native finally only, record FinalizeAt.context at each targeted entry along this checked transfer. Never borrow an index from another event or replace the pending reason. */
export function selectNative(frame: mut<Frame>, departure: Departure): void {
    design();
}

/** [lld] On resumesWaiting complete only local cleanup and carry selectors to later finalizers. Otherwise send each native group to its completed destination or implicit exit. Emit an implicit terminal return or yield break only at the root. */
export function writeFallthrough(frame: mut<Frame>, source: Source, id: StatementRef, event: Event): void {
    design();
}

/** [lld] Declare the owned payload of a pending return with a physical or authored end before entering a native protected region. Share storage with an enclosing join. */
function reservePending(frame: mut<Frame>, source: Source, last: StatementRef): void {
    design();
}

/** [lld] Emit one source protected body with its live handler and optional native finalizer. Protected.offers decides whether a handler must run outside catch and whether the body needs a reader. */
export function protectedRegion(frame: mut<Frame>, source: Source, node: Protected, finalizer: uint32 | null): void {
    design();
}

/** [lld] Reserve one fresh integer selector and the lexical loop and join boundaries of a protected local iterator. */
function openReader(frame: mut<Frame>): void {
    design();
}

/** [lld] Forward each selected outer exit after disposal. A transfer can cross another reader, so emit it in the enclosing scope. Reserve fresh C# identifiers for the local function, cursor and test. */
function closeReader(frame: mut<Frame>): Reader {
    design();
}

/** [lld] Record a crossing at its source, set the selector and end this local iterator. Keep internal jumps in their own lexical scope. */
function acrossReader(frame: mut<Frame>, exit: ReaderExit): boolean {
    design();
}

/** [lld] Target the selected pending join directly or through its local iterator. */
function jumpToJoin(frame: mut<Frame>, position: uint32): void {
    design();
}
