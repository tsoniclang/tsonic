import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Execution, Routine } from "../../tree/routine.js";
import type { Source } from "../frame/source.js";
import type { Suspension, Resumption, Delivery } from "@program/targets/control/events";

/** [lld] Reserve explicit fields only for a suspended address that must survive outside the native async function. CLR locals, managed cells and implicit inputs live in the native continuation. Never search another definition for a completion proof. */
export function execution(source: Source, routine: Routine): Execution {
    design();
}

/** [lld] Use native await or yield when legal. Use the CLR awaiter for synchronous completion of ready children and the published close opportunity at a pending gate. Protect the actual await at pending. Success reaches resume. The body of the handler runs the pending failed transfer before rethrowing. Keep close independent. */
export function suspend(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32, job: boolean): uint32 {
    design();
}

/** [lld] Use the matching context and delivery. Resume after the completed child without repeating a selector, transfer or prefix. */
export function resume(
    frame: mut<Frame>,
    source: Source,
    wait: Suspension,
    active: Resumption,
    delivery: Delivery,
): void {
    design();
}
