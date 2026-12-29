import { design } from "../../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Point } from "@core/bodies/structure";
import type { Cleanup, Region } from "@program/targets/control/cleanup";
import type { Departure, EntryKey } from "@program/targets/control/events";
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

/** [lld] Declare the region's initial values at its lexical entry. */
export function declareGuards(frame: mut<Frame>, region: Region): void {
    design();
}

/** [lld] Place only guards whose Region.enter is null at fresh routine entry. A named enter belongs to its sequence, including each new loop iteration. */
export function freshGuards(frame: mut<Frame>, source: Source): void {
    design();
}

/** [lld] Read the reachable phase’s ordinary local completion through outcomesAt. If each completed signal is absent or Cleanup.first is Arrive, this signal needs no work even when other signals or pending contexts differ. A resumed wait can carry residual work. Let enterCleanup apply Cleanup.first once even for that case. */
export function completedAt(frame: Frame, source: Source, at: Point): borrow<Departure | null, source> {
    design();
}

/** [lld] Consume a normal projected path once at its named completion. */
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
