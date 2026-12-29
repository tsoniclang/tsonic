import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Traversal } from "@core/bodies/statements";
import type { Use, ItemDelivery, Suspension } from "@program/targets/control/events";

/** [lld] Use the selected elements, scalars, cursor call or producer request once. Await only the named waiting request. */
export function request(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    producer: uint32,
): uint32 {
    design();
}

/** [lld] Declare the item with the selected access, source stability and support. Only an explicit index creates a source index binding. */
export function deliver(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    value: uint32,
): void {
    design();
}

/** [lld] Take the named exhausted outcome without reading a nonexistent item. */
export function exhaust(frame: mut<Frame>, source: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}

/** [lld] Run the selected early source close after the current item. Preserve failed-request consumption and failure precedence. */
export function close(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    value: uint32,
): void {
    design();
}
