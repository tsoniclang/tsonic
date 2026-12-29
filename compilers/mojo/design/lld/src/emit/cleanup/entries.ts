/** [lld]
 * Owns: One projected cleanup per physical representation and its direct entry labels.
 * Excludes: Determining liveness, invasively modifying the plan or rebuilding entry chains.
 */

import type { Point, BindingRef } from "@core/bodies/structure";
import type { Installation } from "../statements/stores.js";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Departure, EntryKey } from "@program/targets/control/events";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup, Region } from "@program/targets/control/cleanup";
import type { List } from "@platform/list";

/** [lld] Use body.cleanup(retained) once after choosing storage. Keep distinct replacement plans even in a scope with a null region. */
export function projectCleanup(body: SelectedBody, retained: List<BindingRef>): Cleanup {
    design();
}

/** [lld] Allocate each projected flag once per activation. Use initial values at routine entry, including regions with no sequence. A suspended routine keeps the bits in its frame across calls to step. A null Region.enter means routine initialization. A flag whose first logical access is a write still needs definite native storage when its assignment and use are in different arms of a shared finalizer. Seed that local Bool from InitialFlag.value at declaration. This seed precedes any path and changes no cleanup decision. At a fresh lexical entry write only flags with initialRead, preserving all later assignments and uses. */
export function initializeFlags(reading: Reading, frame: mut<Frame>, suspended: boolean): void {
    design();
}

/** [lld] Name the Boolean field with the published scope and guard coordinates. */
export function flagField(scope: uint32, position: uint32): string {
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

/** [lld] Push one snapshot per Entry.sample in order before changes. Pop exactly this entry’s snapshots before proceeding to success. Emit one entry join for its named start. Follow NoWork, the selected ordered suffix or a general step, then success or onFailure. Use Cleanup.first once for an external key. Drive only effective Entry.success keys until arrival. */
export function entryBlock(
    reading: Reading,
    frame: mut<Frame>,
    key: EntryKey,
    installation: Installation | null,
): void {
    design();
}

/** [lld] Match Region.enter to Sequence.enter with samePoint. Initialize routine flags once and reset named flags only at their own fresh entry. Return whether a prefix was written. Use the core structure samePoint comparison for scope entries. Skip an initial write only when InitialFlag.initialRead is false. Report a prefix only if some write was emitted. */
export function enterScope(frame: mut<Frame>, region: Region | null, point: Point): boolean {
    design();
}
