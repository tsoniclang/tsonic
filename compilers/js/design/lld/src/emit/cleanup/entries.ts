import type { Point } from "@core/bodies/structure";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { SelectedBody, Signal, Disposition } from "@program/targets/control/bodies";
import type { Cleanup, Entry, StepRef } from "@program/targets/control/cleanup";
import type { Block } from "../../tree/block.js";
import type { Event, Arrival, Outcome, Departure, EntryKey, Outcomes } from "@program/targets/control/events";

/** [lld] Select native protected regions by their supplied entries. For shared work emit one lexical copy per distinct native context. */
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

/** [lld] On successful fallthrough of the active finalizer, after any local ends, use its entry row to set the next selector and mark any intervening native catches skipped by the resumed raise. */
export function resumeWaiting(frame: mut<Frame>, source: Source): void {
    design();
}

/** [lld] Mark only the native handlers inside the supplied arrival. Resume a later leg only after its finalizer completes. */
function bypass(frame: mut<Frame>, arrival: Arrival): void {
    design();
}

/** [lld] Render a supplied local or conditional cleanup plan as native blocks. Never run the verifier graph in the output. */
/** [lld] Emit the addressed steps with guard branches and explicit success and residual failure paths. Use the prepared assignment at Install including its residual entry. At EndRange execute the prepared native operation once under the selected action failure. Share each lexical continuation by its supplied identity. */
/** [lld] At Install include the prepared writes in the current branch. Assignment needs no additional scope. */
export function writeGeneral(
    frame: mut<Frame>,
    source: Source,
    entry: Entry,
    start: StepRef,
    installation: Block | null,
): void {
    design();
}

/** [lld] Apply the local action of one representative, with the supplied assignment or invocation for replacement. Use the plain operation in a context without replacement work. */
function perform(
    frame: mut<Frame>,
    source: Source,
    row: Outcomes,
    kind: Signal,
    installation: Block | null,
): Disposition {
    design();
}

/** [lld] Apply the signal directly for a single row or group. Otherwise branch only around the distinct local work. Preserve native control and the original waiting transfer outside the group. */
export function writeSignal(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    kind: Signal,
    installation: Block | null,
): void {
    design();
}
