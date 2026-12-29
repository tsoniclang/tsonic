import { design } from "../../../design.js";
import type { StatementRef } from "@core/bodies/structure";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Departure, Transfer } from "@program/targets/control/events";

/** [lld] Sample the entry before applying its own changes and use the selected cleanup start once. Keep a displaced payload live until its residual end. */
export function depart(frame: mut<Frame>, source: Source, departure: Departure): void {
    design();
}

/** [lld] Write the surviving return, jump, exception, handler, finally or close at its supplied destination. Arrival never repeats an installation. */
export function arrive(frame: mut<Frame>, source: Source, transfer: Transfer): void {
    design();
}

/** [lld] Write the selected Leave as a native prefix. Keep the payload first only when this prefix emits work. */
export function leaving(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    payload: uint32 | null,
    mode: string,
): uint32 | null {
    design();
}
