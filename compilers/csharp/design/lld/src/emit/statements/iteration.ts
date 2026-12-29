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

/** [lld] Declare the item with the selected access, source stability and support. A suspended list element loan uses Loan.Index over the actual block and current saved position. Capture neither an advancing loop counter nor a transient CLR byref. Only an explicit index creates a source index binding. */
export function deliver(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    value: uint32,
): void {
    design();
}

/** [lld] Take the named exhausted outcome without reading a nonexistent item. Follow each selected native group’s exhausted path. */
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

/** [lld] Bind a retained loan under the original name. Its ordinary place reads use the descriptor's Value. This is an alias, so never allocate a new cell for the referent. */
export function retainLocal(frame: mut<Frame>, home: uint32, descriptor: uint32): void {
    design();
}

/** [lld] Return the native element or a retained indexed descriptor for a suspended byref. Capture the selected storage and position once, before the first suspension. */
export function traversalElement(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    collection: uint32,
    index: uint32,
): uint32 {
    design();
}

/** [lld] Evaluate the traversal source once. For a suspended, unchanged read descriptor with no address requirement reserve a value save. Other byref saves keep their location. */
export function traversalSource(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
): uint32 {
    design();
}
