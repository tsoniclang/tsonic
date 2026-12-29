import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Suspension, Resumption, FinalizeAt, Outcome } from "@program/targets/control/events";

/** [lld] End owned inputs on the selected initial closed path without running the lazy body. Keep the closing yield break only in a synchronous iterator. An async activation renders this block in CloseUnopened. Omit the guard or override for no work. */
export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    design();
}

/** [lld] Detach outstanding work on the owner, end only a held offer, then follow the supplied closed route including failures and pending work. */
export function closePaused(frame: mut<Frame>, source: Source, wait: Suspension, active: Resumption): void {
    design();
}

/** [lld] Native yield transfers its item to the requesting consumer. Try offerAtJoin on the closed arrival then on FinalizeAt entries of its ordered continuation until the first active join. Leave any intervening native finally to the CLR. A close between that yield and its resume takes the selected pending closed path, omitting only the claimed offer and ends already protected by outer finally blocks. With no work emit yield alone. Otherwise use try/finally around yield with a local resume flag. Use the selected group at the pending event for a close during a finalizer. */
export function emitOffer(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): void {
    design();
}

/** [lld] When the closed destination is an active explicit join, arm this one offer. On resumption check Interrupted first and send the already selected close work to that join. Otherwise leave normal yield emission unchanged. */
function offerAtJoin(frame: mut<Frame>, destination: FinalizeAt, end: uint32, value: uint32): boolean {
    design();
}

/** [lld] Write the offer and its matching close work for one pending group. Match a claim through its supplied resumption index. */
function offerGroup(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32, closed: Outcome | null): void {
    design();
}
