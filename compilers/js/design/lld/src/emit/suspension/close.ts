/** [lld] Keep close before initial entry separate from close of a paused activation. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Resumption, Suspension } from "@program/targets/control/events";

/** [lld] Emit an input guard only for actual closed-path work. Transfer its rights into the same iterator on first request. Never enter the body on initial close. */
export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    design();
}

/** [lld] Read Event.at(Resumption.context) and deliver close in the given context, including the outstanding request, held offer, active regions and selected residual failure. */
export function closePaused(frame: mut<Frame>, source: Source, waiting: Suspension, active: Resumption): void {
    design();
}
