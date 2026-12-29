import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Departure, Transfer } from "@program/targets/control/events";

/** [lld] Sample the entry before applying any departure changes and use the selected cleanup start once. Keep a displaced payload live until its residual end. */
export function depart(frame: mut<Frame>, source: Source, departure: Departure): void {
    design();
}

/** [lld] Write the surviving return, jump, exception, handler, finally or close at its supplied destination. Arrival never repeats an installation. */
export function arrive(frame: mut<Frame>, source: Source, transfer: Transfer): void {
    design();
}
