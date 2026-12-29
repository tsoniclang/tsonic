import { design } from "../../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Point } from "@core/bodies/structure";
import type { Cleanup, Region } from "@program/targets/control/cleanup";
import type { Departure, EntryKey, Event } from "@program/targets/control/events";
import type { Homes } from "../frame/bindings.js";

/** [lld] Call body.cleanup once with the exact retained homes. Keep visible ends even when no native storage needs release. */
export function projectCleanup(body: SelectedBody, homes: Homes): Cleanup {
    design();
}

/** [lld] Enter at Cleanup.first(key), stop at Arrive and follow Entry.success directly. At each retained entry, sample its guards, apply the selected entry changes once and choose NoWork, OrderedStart or StepRef. Preserve local installations. */
export function enterCleanup(
    frame: mut<Frame>,
    source: Source,
    start: Departure | EntryKey,
    installation: uint32 | ContentCall | null,
): void {
    design();
}

/** [lld] Reserve bool homes from the projection before any unopened close or ordinary use. */
export function reserveGuards(frame: mut<Frame>, source: Source): void {
    design();
}

/** [lld] Declare each guard with the supplied InitialFlag.value at fresh region entry. InitialFlag.initialRead false permits omission in a language with matching flow rules. C# verifies a finally block from the assignments before the try, even when every language path to the read writes the guard inside that try. Keep the initialization for definite assignment. Resumption never repeats it. */
export function declareGuards(frame: mut<Frame>, region: Region): void {
    design();
}

/** [lld] Place only guards whose Region.enter is null at fresh routine entry. A named enter belongs to its sequence, including each new loop iteration. Reserve conditional anonymous homes with default values in the routine before any guarded branch. Only C# storage is reserved here. Construct the owner and any backing cell in its original arm, and keep each occupancy update there. */
export function freshGuards(frame: mut<Frame>, source: Source): void {
    design();
}

/** [lld] Report whether any reachable row has a completed path so its operand can be evaluated before the completion. This query never chooses a row. */
export function completedAt(source: Source, at: Point): boolean {
    design();
}

/** [lld] Consume a normal projected path once at its named completion. For a list of rows, pass each group’s completed departure to enterCleanup even when Cleanup.first is Arrive. A selector may need to reach the next finalizer. */
export function completeAt(frame: mut<Frame>, source: Source, at: Point): void {
    design();
}

/** [lld] A prepared operation whose native implementation shortens a range and ends all removed items. Consume it once in the supplied EndRange action, keeping the action’s residual failure branch. */
export class ContentCall implements ImplicitlyCopyable {
    readonly expression: uint32;

    constructor(expression: uint32) {
        design();
    }
}

/** [lld] Write the failed path of each native group once. A call catches and rethrows only when there is local failure work or a selector to carry. A bounds check emits its own fault after this work. */
export function failAt(frame: mut<Frame>, source: Source, event: Event): void {
    design();
}
