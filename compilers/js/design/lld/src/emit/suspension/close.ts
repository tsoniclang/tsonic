import type { Block } from "../../tree/block.js";
import type { Binding } from "../../tree/binding.js";
import type { Id } from "@base/identity/id";
/** [lld] Keep close before initial entry separate from close of a paused activation. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Suspension } from "@program/targets/control/events";

/** [lld] Emit an input guard only for actual closed-path work. Transfer its rights into the same iterator on first request. Never enter the body on initial close. */
export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    design();
}

/** [lld] At the suspension point emit the closed signal, using only its checked cases and the event’s native groups. Preserve its outstanding request, held offer and residual work. */
export function closePaused(frame: mut<Frame>, source: Source, waiting: Suspension): void {
    design();
}

/** [lld] Mark the native return at an offer under a handler, before running even the first end on the closed path. */
export function beginClose(frame: mut<Frame>): void {
    design();
}

/** [lld] Propagate a close failure past an enclosing source catch before binding an error cell or running user code. */
export function bypassClosed(frame: mut<Frame>, caught: Id<Binding>): void {
    design();
}

/** [lld] Keep an incoming close out of the finalizer's own local handlers during a yield in that finalizer. Restore it after normal completion or a propagated failure. Errors replace pending transfers. A return, break or continue cannot leave the finalizer. */
export function preserveClose(frame: mut<Frame>, body: Block): Block {
    design();
}
