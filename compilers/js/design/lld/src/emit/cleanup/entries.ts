import type { Point } from "@core/bodies/structure";
/** [lld] Select native protected regions by their supplied entries. For shared work emit one lexical copy per distinct native context. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Block } from "../../tree/block.js";
import type { Event, Arrival, Outcome, Departure, EntryKey } from "@program/targets/control/events";

/** [lld] Call body.cleanup(retained()) once. Preserve null regions, nonempty scope entries, local installations and all successors. */
export function projectCleanup(body: SelectedBody): Cleanup {
    design();
}

/** [lld] Start at Cleanup.first for a departure or replacement, including failed work. Follow only resolved Entry.success from there. Arrive has no entry work. Set a required FinalizeAt selector after the final successful action. A failed action selects its own arrival. For each projected entry sample its guards before any changes. Apply Entry.changes exactly once even at NoWork and on a continuation or failed end. No event or departure owns a separate change. Dispatch NoWork, OrderedStart or StepRef directly. Continue with success or the specified failure replacement, including a local store named by EntryKey with its prepared installation. */
export function enterCleanup(
    frame: mut<Frame>,
    source: Source,
    start: Departure | EntryKey,
    installation: Block | null,
): void {
    design();
}

/** [lld] Emit a single handler for a departure or all selected failure groups of one event when failure has native work before propagation. Native throw already preserves the original error across a silent chain. */
export function protectedWork(
    frame: mut<Frame>,
    source: Source,
    body: Block,
    failure: Departure | Event,
    install: Block | null,
): void {
    design();
}

/** [lld] Enter the named completion's projected departure at the construct, after evaluating its inputs. */
export function complete(frame: mut<Frame>, source: Source, point: Point): void {
    design();
}

/** [lld] An expression can remain inline through completion only if its projected completion requires no native action. */
export function quiet(frame: Frame, source: Source, point: Point): boolean {
    design();
}

/** [lld] Enter only an actual projected departure. Local and impossible outcomes require no transfer. */
export function onExit(frame: mut<Frame>, source: Source, outcome: Outcome | null): void {
    design();
}

/** [lld] Set exactly the selector required by this arrival after successful work. */
function selectArrival(frame: mut<Frame>, source: Source, arrival: Arrival): void {
    design();
}

/** [lld] After the selected completion cleanup of a waiting finalizer, use the active entry context and install the first arrival from the innermost Waiting.resume, when present. Native finally carries the pending completion. */
export function resumeWaiting(frame: mut<Frame>, source: Source): void {
    design();
}

/** [lld] Mark the native catches between the failing action and its supplied CatchAt or Finish. Only run after all its selected work has completed. */
function bypass(frame: mut<Frame>, departure: Departure): void {
    design();
}
