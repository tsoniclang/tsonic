/** [lld]
 * Owns: One projected cleanup per physical representation and its direct entry labels.
 * Excludes: Determining liveness, invasively modifying the plan or rebuilding entry chains.
 */

import type { Installation } from "../statements/stores.js";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Departure, EntryKey } from "@program/targets/control/events";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup, Region } from "@program/targets/control/cleanup";
import type { List } from "@platform/list";
import type { BindingRef } from "@core/bodies/structure";

/** [lld] Use body.cleanup(retained) once after choosing storage. Keep distinct replacement plans even in a scope with a null region. */
export function projectCleanup(body: SelectedBody, retained: List<BindingRef>): Cleanup {
    design();
}

/** [lld] Complete a lexical region after its child blocks. With no region, keep only transfers. For Ordered choose one common tail or a single native finally under writer.md. A general projection uses its own joins. */
export function finishScope(frame: mut<Frame>, region: Region | null): void {
    design();
}

/** [lld] Read the named entry. The projected first Entry alone owns the change list. Sample its guards before applying it once, including a continuation, a failed end and NoWork. Neither an Event nor a Departure applies changes. Emit PassOn, EnterCleanup or Handler according to the selected failure disposition. */
export function enterCleanup(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure,
    installation: Installation | null,
): void {
    design();
}

/** [lld] Push one snapshot per Entry.sample in order before changes. Pop exactly this entry’s snapshots before proceeding to success. Emit one entry join for its named start. Follow NoWork, the selected ordered suffix or a general step, then success or onFailure. */
export function entryBlock(
    reading: Reading,
    frame: mut<Frame>,
    key: EntryKey,
    installation: Installation | null,
): void {
    design();
}

/** [lld] Initialize the native flags from Region.initial on each entry. */
export function enterScope(frame: mut<Frame>, region: Region | null): void {
    design();
}
