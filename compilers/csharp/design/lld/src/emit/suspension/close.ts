import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Suspension, FinalizeAt, Outcome } from "@program/targets/control/events";

/** [lld] End owned inputs on the selected initial closed path without running the lazy body. Keep the closing yield break only in a synchronous iterator. An async activation renders this block in CloseUnopened. Omit the guard or override for no work. */
export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    design();
}

/** [lld] For each selected native group emit only the unprotected closed transfer at the suspension operation. Return its catch block or null. The runtime owns the child and any close failure. Never detach a second time. For a task gate select Resumption.outstanding by the group context. While emitting that transfer the gate has already taken this child. Restore the prior claim before the next group. An asynchronous traversal retains its own cursor close. */
export function closePaused(frame: mut<Frame>, source: Source, wait: Suspension): uint32 | null {
    design();
}

/** [lld] Native yield transfers its item to the requesting consumer. Try offerAtJoin on the closed arrival then on FinalizeAt entries of its ordered continuation until the first active join for a yielding finalizer. Leave any intervening native finally to the CLR. A close between that yield and its resume takes the selected closed path at Suspension.point, omitting only the claimed offer and ends already protected by outer finally blocks. With no work emit yield alone. Otherwise use try/finally around yield with a local resume flag. Use the selected group at the suspension operation for a close during a yielding finalizer. Errors in a finalizer replace pending transfers and await keeps ordinary CLR suspension. */
export function emitOffer(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): void {
    design();
}

/** [lld] When the closed destination is an active explicit join, arm this one offer. On resumption check Interrupted first and send the already selected close work to that join. Otherwise leave normal yield emission unchanged. */
function offerAtJoin(frame: mut<Frame>, destination: FinalizeAt, end: uint32, value: uint32): boolean {
    design();
}

/** [lld] Write the offer and its matching close work for one suspension group. Match a claim through its supplied resumption index. */
function offerGroup(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32, closed: Outcome | null): void {
    design();
}
