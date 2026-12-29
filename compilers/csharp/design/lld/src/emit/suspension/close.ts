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
