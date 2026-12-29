/** [lld] Choose native control for each actual pause. Re-entry never evaluates a completed operand again. */
import { design } from "../../../design.js";
import type { uint32, mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Resumption, Suspension } from "@program/targets/control/events";

/** [lld] Honor immediate completion, required turn, cancellation, pending and resume points. Save only the named values, rights, offer and outstanding request in the active case. */
export function suspend(frame: mut<Frame>, source: Source, waiting: Suspension): void {
    design();
}

/** [lld] Consume the supplied delivery exactly once under its original waiting and closing context. Enter its continuation after the completed child. */
export function resume(frame: mut<Frame>, source: Source, waiting: Suspension, active: Resumption): void {
    design();
}

/** [lld] Select the case of this suspension by Resumption.context matching the index supplied by Event.index. */
export function activeCase(frame: Frame, source: Source, waiting: Suspension): uint32 {
    design();
}
