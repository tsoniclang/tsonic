/** [lld]
 * At the sole end of a saved open background result, perform the selected disposal operation in place of an ordinary release, keeping the same failure continuation.
 * A joined exit may contain a failure continuation for a supplier that has
 * no Rust cleanup. Retain the continuation only for an end that can fail.
 * For an infallible supplier consume the value at the same point.
 * For a projected open payload the end requirement on the containing routine supplies its
 * operation, failure and executor. Consume the displaced value returned by the exchange.
 * Never move a field out of a mutable loan or end the installed value instead.
 * Whole bindings share the physical end decision with their frame. Call a fallible end if any application requires it, including when the selected binding itself is infallible.
 * Resolve the physical owner and its fields through the binding correspondence.
 * Keep the written binding for order, address, modes and generic obligations.
 * Match an ending return binding across the waiting stack. Use the matching protected statement’s finalizer for the PendingPart label.
 * Owns: Native consumption at a selected end, and duty flag updates.
 * A separate value or storage end drops an owner with a native end at the selected point, including complete recursive storage.
 * Excludes: Inferring an end from native reachability.
 */

import { design } from "../../../design.js";
import { type CleanupInput } from "./input.js";
import { type Change } from "@program/targets/control/events";
import { type EndFailure } from "../../tree/statement.js";
import type { Source } from "../frame/source.js";
import { type mut } from "@platform/core";
import { type List } from "@platform/list";
import { type End, EndValue } from "@program/targets/control/cleanup";
import type { ExpressionId, Frame } from "../frame/frame.js";

/** [lld] Select exactly one statement for a required end, preserving its failure destination and executor. End a value with a known expression, such as the old value of an exchange that has installed its replacement. */
export function endHeld(frame: mut<Frame>, page: Source, end: EndValue, failed: EndFailure, value: ExpressionId): void {
    design();
}

/** [lld] Use the family decision at the selected binding or field for both a retained owner and its replacement. End a value at its supplied location, a removed interval from high to low after shortening, an unclaimed offer or explicit physical storage. At a join, consume an occupied intact holder first as a whole. Otherwise take each separated field from its own slot with the original guard and field order. Keep the original site. Before forming a place expression check that an end requires native work. A no-op cannot count as a read of its binding. A structure of any depth ends by the loop of its own release, not by one nested drop for each level. */
export function writeEnd(frame: mut<Frame>, page: Source, end: End, failed: EndFailure, input: CleanupInput): void {
    design();
}

/** [lld] Whether this end takes the fields of a separated holder one by one and two or more of them can fail. A common
 * installation then has no single Result of the old value. */
export function endsInParts(frame: Frame, page: Source, end: EndValue): boolean {
    design();
}

/** [lld] Sample each unless guard before the corresponding writes, then execute just the enabled writes in order. Never resample an entry condition after a write. */
export function applyChanges(frame: mut<Frame>, changes: List<Change>): void {
    design();
}
