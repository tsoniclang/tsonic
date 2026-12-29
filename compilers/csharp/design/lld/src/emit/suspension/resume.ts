import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Execution, Routine } from "../../tree/routine.js";
import type { Source } from "../frame/source.js";
import type { Suspension } from "@program/targets/control/events";

/** [lld] Reserve explicit fields only for a suspended address that must survive outside the native async function. CLR locals, managed cells and implicit inputs live in the native continuation. Never search another definition for a completion proof. */
export function execution(source: Source, routine: Routine): Execution {
    design();
}

/** [lld] Use one await protected at Suspension.point. The child owner detaches on close. Select the gated producer for an outstanding child or held offer. Send a successful value to resume once. */
export function suspend(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32, job: boolean): uint32 {
    design();
}

/** [lld] On successful wait apply point.completed after delivery and then resume.completed. Keep the CLR value only across residual work. A request postpones point.completed until it actually has an item. Failure and close bypass success. */
export function resume(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): uint32 {
    design();
}
