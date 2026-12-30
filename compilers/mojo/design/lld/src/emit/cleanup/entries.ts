/** [lld]
 * Owns: One projected cleanup per physical representation and its direct entry labels.
 * Excludes: Determining liveness, invasively modifying the plan or rebuilding entry chains.
 */

import type { Uint32Vector } from "@base/identity/uint32-vector";
import { design } from "../../../design.js";
import { type Point, type BindingRef, samePoint } from "@core/bodies/structure";
import { type Departure, EntryKey } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { List } from "@platform/list";
import type { Installation } from "../statements/stores.js";
import type { Cleanup, Region } from "@program/targets/control/cleanup";
import type { Reading } from "../frame/source.js";
import { type uint32, type mut, is } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import { guard } from "./ends.js";

/** [lld] Project once using retained bindings and the types requiring a planned end through a loan. Keep distinct replacement plans even in a scope with a null region. */
export function projectCleanup(body: SelectedBody, retained: List<BindingRef>, through: Uint32Vector): Cleanup {
    design();
}

/** [lld] Name the Boolean field with the published scope and guard coordinates. */
export function flagField(scope: uint32, position: uint32): string {
    design();
}

/** [lld] Allocate each projected flag once per activation. Use initial values at routine entry, including regions with no sequence. A suspended routine keeps the bits in its frame across calls to step. A null Region.enter means routine initialization. Use InitialFlag.initialRead at the declaration for a routine flag. The producer accounts for multiple entry paths of a finalizer when deciding whether the initial value must be written. A false initialRead leaves only a typed declaration. At a fresh lexical entry write only flags with initialRead, preserving all later assignments and uses. */
export function initializeFlags(reading: Reading, frame: mut<Frame>, suspended: boolean): void {
    design();
}

/** [lld] Read the named entry. The projected first Entry alone owns the change list. Sample its guards before applying it once, including a continuation, a failed end and NoWork. Neither an Event nor a Departure applies changes. Emit PassOn, EnterCleanup or Handler according to the selected failure disposition. `stop` names the native statement that ends the chain early: an exit out of a native `try` with a handler emits the ends inside of that `try` and leaves the rest to the statement behind it. */
export function enterCleanup(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure,
    installation: Installation | null,
    stop: EntryKey | null,
): void {
    design();
}

/** [lld] Push one snapshot per Entry.sample in order before changes. Pop exactly this entry’s snapshots before proceeding to success. Emit one entry join for its named start. Follow NoWork, the selected ordered suffix or a general step, then success or onFailure. Use Cleanup.first once for an external key. Drive only effective Entry.success keys until arrival. `stop` has the meaning of `enterCleanup`. The caller places the block. */
export function entryBlock(
    reading: Reading,
    frame: mut<Frame>,
    key: EntryKey,
    installation: Installation | null,
    stop: EntryKey | null,
): void {
    design();
}

/** [lld] Match Region.enter to Sequence.enter with samePoint. Initialize routine flags once and reset named flags only at their own fresh entry. Return whether a prefix was written. Use the core structure samePoint comparison for scope entries. Skip an initial write only when InitialFlag.initialRead is false. Report a prefix only if some write was emitted. */
export function enterScope(frame: mut<Frame>, region: Region | null, point: Point): boolean {
    design();
}
