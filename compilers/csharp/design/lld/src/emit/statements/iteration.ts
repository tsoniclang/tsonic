import { design } from "../../design.js";
import { type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Traversal, type Loop } from "@core/bodies/statements";
import { type Use, type Suspension, type ItemDelivery, type Event } from "@program/targets/control/events";
import { BindingRef } from "@core/bodies/structure";

/** [lld] Use the selected elements, scalars, cursor call or producer request once. Await only the named waiting request. Protect the request at its own event. Keep the bool of a native advance distinct from the item. Reuse the out slot reserved at routine entry for a conditionally occupied item. Declare only the other out slots at the request, in scope after a protected call. An async cursor protects the await once. The expression that starts the advance has its own boundaries. The cursor advance supplies the test, distinct from the request. Its null observation is evaluated once. Keep the out argument as the same slot reference as its declaration until final name selection. */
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

/** [lld] Take the named exhausted outcome without reading a nonexistent item. Follow each selected native group’s exhausted path. Read exhausted on request even when the advance waits. Then follow left at the named exhaustion point. The two events can have different work. */
export function exhaust(frame: mut<Frame>, source: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}

/** [lld] Return the native element or a retained indexed descriptor for a suspended byref. Pass the cursor at its selected width and convert only a signed coordinate. Capture the selected storage and position once, before the first suspension. Use the same indexed location for other retained byref items including a borrowed interface receiver. */
export function traversalElement(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    collection: uint32,
    index: uint32,
): uint32 {
    design();
}

/** [lld] Evaluate the traversal source once. For a suspended, unchanged read descriptor with no address requirement reserve a value save. Other byref saves keep their location. Finish the source handoff after the saved value is available. Its guard can feed both failure and exhaustion. */
export function traversalSource(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
): uint32 {
    design();
}

/** [lld] At a loop test or a traversal exhaustion, follow each active implicit left edge in its group. A native break implements the destination. */
export function implicitLeave(frame: mut<Frame>, source: Source, event: Event): void {
    design();
}

/** [lld] An implicit native request needs no separate work on success, exhaustion, failure or close. An explicit advance is required when any selected start still has work. For a producer also keep the saved cursor at its home when an ordered or general cleanup can end it on a body exit, including failure while returning. */
export function nativeRequest(source: Source, loop: Traversal<Use, Suspension, ItemDelivery>): boolean {
    design();
}

/** [lld] Select the payload after the cursor’s presence test. For a borrowed structured item with a retained address use UnionLoan.Place<T> before suspension. For an immediate use, project the arm directly. Copy or take only as directed by delivery. A receiver supplied to an interface also requires this location. */
export function cursorItem(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    result: uint32,
): uint32 {
    design();
}

/** [lld] Append remaining elements starting at first, moving each exactly once into the existing receiver. The same ordered loop handles a fixed rest and a skipped suffix. The destructuring writer also calls this directly to collect the remaining elements into the skipped owner when a rest value is discarded. Use a declaration and references to one unsigned counter slot in the loop header. */
export function appendTail(frame: mut<Frame>, source: Source, base: uint32, home: BindingRef, first: uint32): void {
    design();
}

/** [lld] Transfer a rest pattern from its first remaining position into independent list storage. */
export function collectTail(frame: mut<Frame>, source: Source, base: uint32, rest: BindingRef, first: uint32): void {
    design();
}

/** [lld] Place the condition prefix and negative break at the actual loop test point. */
export function testInBody(frame: mut<Frame>, block: uint32, test: uint32, stop: uint32): void {
    design();
}

/** [lld]
 * True if C# admits the statement in the head of a for loop: a declaration, an expression or an assignment without a
 * comment. A first value that needs its own if statement stands before a while loop instead.
 */
export function headerPart(frame: Frame, position: uint32): boolean {
    design();
}

export function headerLocal(frame: Frame, source: Source, node: Loop<Use>): uint32 | null {
    design();
}

/** [lld] Stabilize the traversal source and bind its scalar offset using the shared index role. Each successful native advance assigns the loop variable. */
export function scalarStep(frame: mut<Frame>, source: Source, use: Use, collection: uint32, item: uint32): uint32 {
    design();
}

/** [lld] Use a native foreach only for a stable collection read or a synchronous producer with a transferable claim. An unchanged source never overrides a selected producer cleanup. An explicit index, retained address or a span that crosses suspension requires the explicit traversal. */
export function forEachSource(
    frame: Frame,
    source: Source,
    node: Traversal<Use, Suspension, ItemDelivery>,
    span: boolean,
): boolean {
    design();
}

export function nextOfCursor(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    cursor: uint32,
): void {
    design();
}

export function nextOfProducer(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    producer: uint32,
): void {
    design();
}

export function closeAfter(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    cursor: uint32,
    scope: uint32,
): void {
    design();
}

/** [lld] Read only the native residual work of the request or close point. Never infer a lifetime from its place. */
function requestWork(source: Source, event: Event): boolean {
    design();
}

/** [lld] Run the selected early source close after the current item. Preserve failed-request consumption and failure precedence. Follow onBreak at the common close. When that point owns a producer end the checked guard and end replace an additional unconditional Dispose. */
function close(frame: mut<Frame>, source: Source, loop: Traversal<Use, Suspension, ItemDelivery>, value: uint32): void {
    design();
}
