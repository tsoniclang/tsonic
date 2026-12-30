import type { Sequence } from "@core/bodies/statements";
import type { ExpressionId } from "../frame/expression.js";
/** [lld] At fresh routine activation reserve every guard once. Give a value only to guards with initialRead and null Region.enter here, before any unopened close or entry change. */
export function initialize(frame: mut<Frame>, source: Source): void {
    design();
}

/** [lld] Restore the Region.initial values with initialRead exactly at its matching Sequence.enter, including on a loop backedge. Skip routine-owned flags and preserve resumed values. */
export function activate(frame: mut<Frame>, source: Source, node: Sequence): void {
    design();
}

/** [lld] Emit the actual observable work and the guard changes on its own edge. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { List } from "@platform/list";
import type { SourceSite } from "@program/rows/program";
import type { End } from "@program/targets/control/cleanup";
import type { Guard, Change } from "@program/targets/control/events";

/** [lld] Reject storageOnly before filtering by native work. An EndValue needs native work for an explicit hook or an active release. The platform reclaims other owners. Other kinds keep their projected work. */
export function nativeEnd(source: Source, work: End): boolean {
    design();
}

/** [lld] Call public return once without opening the iterator. Await the result only when the method exists. Keep both operations on the selected failure route. */
function endSequence(frame: mut<Frame>, value: ExpressionId): void {
    design();
}

/** [lld] Use endSequence only for EndValue.mayWait. Use the selected hook for EndValue. EndOffer writes nothing, because a native generator closes only after its request received the item. EndRange uses the prepared operation in writeGeneral. Both a storageOnly EndValue and ReleaseStorage are inconsistent with the empty retained set. */
export function writeEnd(frame: mut<Frame>, source: Source, work: End, site: SourceSite): void {
    design();
}

/** [lld] Assign the projected local booleans in order. Observe unless on the supplied snapshot, including transfers with no remaining physical work. */
export function applyChanges(frame: mut<Frame>, changes: List<Change>): void {
    design();
}

/** [lld] Snapshot a guard in the current entry before any transfer or entry change. */
export function capture(frame: mut<Frame>, guard: Guard): void {
    design();
}

/** [lld] Use the snapshot belonging to this entry, including in a nested failure branch. */
export function sampled(frame: mut<Frame>, guard: Guard): ExpressionId {
    design();
}
