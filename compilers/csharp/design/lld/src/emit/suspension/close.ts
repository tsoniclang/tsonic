import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Suspension, Resumption } from "@program/targets/control/events";

/** [lld] End owned inputs on the selected initial closed path without running the lazy body. Omit the guard for no work. */
export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    design();
}

/** [lld] Detach outstanding work on the owner, end only a held offer, then follow the supplied closed route including failures and pending work. */
export function closePaused(frame: mut<Frame>, source: Source, wait: Suspension, active: Resumption): void {
    design();
}

/** [lld] Native yield transfers its item to the requesting consumer. A close between that yield and its resume takes the selected pending closed path, omitting only the claimed offer and ends already protected by outer finally blocks. With no work emit yield alone. Otherwise use try/finally around yield with a local resume flag. The delegated cursor itself is disposed by foreach. */
export function emitOffer(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): void {
    design();
}
