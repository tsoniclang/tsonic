import type { List } from "@platform/list";
import type { Signal, Disposition } from "@program/targets/control/bodies";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { BindingRef } from "@core/bodies/structure";
import type { NativeGroup } from "@program/targets/control/cleanup";
import type { Event } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Record the specific selected alternative as written, native or checked impossible. Use its index or its actual native group. An absent signal contributes no obligation. */
export function account(
    frame: mut<Frame>,
    event: Event,
    row: uint32 | NativeGroup,
    kind: Signal,
    how: Disposition,
): void {
    design();
}

/** [lld] Account for this operation implemented by native syntax in the applicable context or groups. No other signal is affected. */
export function nativeStep(frame: mut<Frame>, source: Source, event: Event, kind: Signal): void {
    design();
}

/** [lld] After writing the node, discharge its native fallthroughs. Transfers with residual actions belong to explicit dispatch. */
export function fallthrough(frame: mut<Frame>, source: Source, events: List<Event>): void {
    design();
}

/** [lld] Test whether any applicable row carries explicit native work. For replacement require a barrier unless every reachable row is a direct install. */
export function explicitWork(frame: Frame, source: Source, event: Event, kind: Signal): boolean {
    design();
}

/** [lld] Does the event supply a failed Path requiring the native check itself, including silent failure propagation? */
export function canFail(event: Event): boolean {
    design();
}

/** [lld] Read the shared destination binding on the possible leave rows of one return or throw. */
export function payload(event: Event): BindingRef | null {
    design();
}

/** [lld] Check the actual result of every delivery at this point. */
export function checkResults(frame: mut<Frame>, source: Source, event: Event): void {
    design();
}

/** [lld] Compare the lexical selector to Waiting.entry at each supplied group index. Event positions are local to that event. */
export function member(frame: mut<Frame>, event: Event, group: NativeGroup): ExpressionId {
    design();
}
