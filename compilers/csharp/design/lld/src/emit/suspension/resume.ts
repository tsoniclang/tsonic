import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Suspension, Resumption, Delivery } from "@program/targets/control/events";

/** [lld] Use native await or yield when legal. Take an immediate producer inline only under its supplied contract. Keep a required turn and cancellation opportunity. */
export function suspend(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): uint32 {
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
