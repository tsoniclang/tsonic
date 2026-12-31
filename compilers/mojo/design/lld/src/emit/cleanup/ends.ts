/** [lld]
 * Owns: Native consumption at a selected end, and duty flag updates.
 * Excludes: Inferring an end from native reachability.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { ConstantId } from "@core/storage/constant";
import type { mut } from "@platform/core";
import type { List } from "@platform/list";
import type { SourceSite } from "@program/rows/program";
import type { OrderedEnd, End } from "@program/targets/control/cleanup";
import type { Change, Guard, Location } from "@program/targets/control/events";
import type { Installation } from "./route.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import type { Block } from "../../tree/block.js";
import type { Type } from "../../tree/type.js";

/** [lld] End a value at its supplied location, a removed interval from high to low after shortening, an unclaimed offer or explicit physical storage. The offer stands in the base of the frame, so test and take it there. Keep the original site. An owned native struct release includes its selected hook and its fields. Use the prepared reference during replacement. Report a vacant indirect destination only when this end emits an actual destructive take through the prepared loan or an untracked projection. A direct move is tracked by Mojo. Take a guarded occupant once. The active outstanding child lives in Head.inner. At its end the runtime close chain has already consumed it. Head.end_child consumes and raises the saved error there to select the remaining failure cleanup. Use the same Frame.kept choice as observations for physical storage and whole occupants. At EndRange consume the native detachment of that exact invocation. Its operands belong to the operation, including the requested resize count. A call need not have a bounds check. Detach before releasing in descending order. The enclosing cleanup step owns the failure continuation. ReleaseStorage of an explicitly retained owner consumes its native representation once. For a function record containing only loans this disposes the independent record without ending its borrowed captures. Empty a kept native value only when it has no explicit end. The range action may also consume a single removed slot. Its carrier determines the native take. */
export function writeEnd(
    reading: Reading,
    frame: mut<Frame>,
    end: End,
    site: SourceSite,
    installation: Installation | null,
): boolean {
    design();
}

/** [lld] Sample each unless guard before the corresponding writes, then execute just the enabled writes in order. Never resample an entry condition after a write. */
export function applyChanges(frame: mut<Frame>, changes: List<Change>): void {
    design();
}

/** [lld] Address the initialized native flag by scope and position. */
export function guard(frame: Frame, flag: Guard): ExpressionId {
    design();
}

/** [lld] Read the designated location or constant without replaying selection. */
export function checkedValue(reading: Reading, frame: mut<Frame>, value: Location | ConstantId): ExpressionId {
    design();
}

/** [lld] Write the selected ordered action. A callable or interface release can have a wider native error type than this selected occurrence. If OrderedEnd.fails is false while its native dispatch release raises, isolate only that invocation and trap a violation of the proof. No catch may cover the following end. Normal and failure exits of a fallible step keep their selected routing. */
export function orderedEnd(
    reading: Reading,
    frame: mut<Frame>,
    end: OrderedEnd,
    installation: Installation | null,
): void {
    design();
}

/** [lld] Read the latest snapshot of this exact guard, or the live flag for an ordered condition or general step with no selected sample. */
export function sampled(frame: Frame, key: Guard): ExpressionId {
    design();
}

/** [lld] Whether Mojo lets this end raise: a local with an explicit end or a value without a hook, whose type can fail at its release. */
export function endRaises(reading: Reading, frame: Frame, end: End): boolean {
    design();
}

/** [lld] Write the call of a function that raises an error of Mojo in a `try` of its own, whose handler raises the Failure of the program with the place of the call. The result is a new name. Null for a call without a result. */
export function translated(
    frame: mut<Frame>,
    form: Id<Type> | null,
    call: ExpressionId,
    place: ExpressionId,
): ExpressionId | null {
    design();
}

/** [lld] Protect code that Mojo lets raise and that the plan has proved not to: `except: unreached()`. */
export function protectProved(frame: mut<Frame>, code: Block): void {
    design();
}
