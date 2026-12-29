import type { ImplicitlyCopyable } from "@platform/core";
import type { Break, Continue } from "../../tree/statement.js";
import { design } from "../../../design.js";
import type { StatementRef } from "@core/bodies/structure";
import type { Protected } from "@core/bodies/statements";
import type { Event, FinalizeAt, Waiting } from "@program/targets/control/events";
import type { Frame, FinalizerJoin } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Departure, Transfer } from "@program/targets/control/events";

/** [lld] Sample the entry before applying its own changes and use the selected cleanup start once. Keep a displaced payload live until its residual end. */
export function depart(frame: mut<Frame>, source: Source, departure: Departure): void {
    design();
}

/** [lld] Write the surviving return, jump, exception, handler, finally or close at its supplied destination. Arrival never repeats an installation. */
export function arrive(frame: mut<Frame>, source: Source, transfer: Transfer): void {
    design();
}

/** [lld] Apply the reachable Acquire of the pending payload before its Leave. Emit the selected events as a native prefix after saving the payload, so a replacing finalizer can release the original result. Preserve the payload before work. A selected FinalizeAt entering an explicit join routes there instead of emitting the original CLR jump. A throw still enters through the CLR fault handler. */
export function leaving(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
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

/** [lld] Keep protected execution and any handler inside the join. Leave it before writing the finalizer, so a replacing transfer reaches the outer join. Run the surviving continuation only on finalizer fallthrough. */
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

/** [lld] Keep the original source handler inside the outer fault boundary. Preserve the escaping Fault itself when a raise can enter this finalizer. */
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

/** [lld] Forward nested entries by their own FinalizeAt.context or issue the native surviving exit. Typed returns and fault delivery use the original homes. */
function resumeWaiting(frame: mut<Frame>, source: Source, pending: Waiting, fault: uint32 | null): void {
    design();
}

/** [lld] Resolve the innermost break or continue and name only a transfer intercepted by another construct. */
export function loopExit(frame: mut<Frame>, loop: StatementRef, breaking: boolean): Break | Continue {
    design();
}

/** [lld] Write the lexical native finalizer once. If emission needed a selector, initialize it outside the protected body and let each incoming FinalizeAt set it. Keep the ordinary CLR pending transfer. */
export function nativeFinally(frame: mut<Frame>, source: Source, last: StatementRef): uint32 {
    design();
}

/** [lld] For native finally only, record FinalizeAt.context at each targeted entry along this checked transfer. Never borrow an index from another event or replace the pending reason. */
export function selectNative(frame: mut<Frame>, departure: Departure): void {
    design();
}

/** [lld] For distinct groups emit each nonempty residual once. Match this event’s supplied indices through their Waiting.entry to its finalizer selector. Keep the explicit join’s selector where present. For a single group the CLR may resume directly after that work. */
export function writeResumed(frame: mut<Frame>, source: Source, last: StatementRef, event: Event): void {
    design();
}
