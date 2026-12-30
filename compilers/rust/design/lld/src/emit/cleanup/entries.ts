/** [lld]
 * Owns: One projected cleanup per physical representation and its direct entry labels.
 * Excludes: Determining liveness, invasively modifying the plan or rebuilding entry chains.
 */

import type { ImplicitlyCopyable } from "@platform/core";
import { design } from "../../../design.js";
import type { Source } from "../frame/source.js";
import { type ExpressionId } from "../frame/frame.js";
import { type Guard } from "@program/targets/control/events";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Departure, EntryKey } from "@program/targets/control/events";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { List } from "@platform/list";
import type { Region } from "@program/targets/control/cleanup";
import type { BindingRef, Point } from "@core/bodies/structure";

/** [lld] Save the evaluated destination and source together until the selected installation. */
export class Prepared implements ImplicitlyCopyable {
    /** [lld] Carry the authored destination through every install of the same replacement. */
    readonly written: BindingRef | null;
    readonly place: ExpressionId;
    readonly slot: BindingRef | null;
    readonly value: ExpressionId;
    constructor(place: ExpressionId, value: ExpressionId, slot: BindingRef | null, written: BindingRef | null) {
        design();
    }
}

/** [lld] The native operation performs the range end at this point, including all removed elements. */
export class RangeCall implements ImplicitlyCopyable {
    readonly at: Point;
    readonly value: ExpressionId;
    constructor(at: Point, value: ExpressionId) {
        design();
    }
}

export type CleanupInput = Prepared | RangeCall | BindingRef | null;

/** [lld] Use body.cleanup(retained) once after choosing storage. Keep distinct replacement plans even in a scope with a null region. */
export function projectCleanup(body: SelectedBody, retained: List<BindingRef>): Cleanup {
    design();
}

/** [lld] Declare each projected boolean on region entry, including fresh routine entry. Write its initial value only for initialRead. Use mut for initialRead or rewritten. */
export function enterRegion(frame: mut<Frame>, region: Region | null): void {
    design();
}

/** [lld] Read the named entry. Sample all guards before applying the projected entry changes once, including at NoWork, continuation and failed end. Emit PassOn, EnterCleanup or Handler according to the selected failure disposition. */
export function enterCleanup(frame: mut<Frame>, page: Source, departure: Departure, input: CleanupInput): void {
    design();
}

/** [lld] Emit one entry join for its named start. Follow NoWork, the selected ordered suffix or a general step, then success or onFailure. */
export function entryBlock(frame: mut<Frame>, page: Source, key: EntryKey, input: CleanupInput): void {
    design();
}

/** [lld] Resolve the guard snapshot from the current cleanup entry. */
export function sampled(frame: mut<Frame>, guard: Guard): ExpressionId {
    design();
}
