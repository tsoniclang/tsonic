/** [lld]
 * Owns: What a cleanup receives, its entry flags and the projection of the plan.
 * Excludes: The writing of the ends, which entries owns.
 */

import { design } from "../../../design.js";
import type { BindingRef, Point } from "@core/bodies/structure";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup, Region } from "@program/targets/control/cleanup";
import type { EntryKey, Guard } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Save the evaluated destination and source together until the selected installation. */
export class Prepared implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly depth: uint32;
    installed: boolean;
    readonly value: ExpressionId;
    /** [lld] Carry the authored destination through every install of the same replacement. */
    readonly written: BindingRef | null;
    constructor(place: ExpressionId, value: ExpressionId, depth: uint32, written: BindingRef | null) {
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

/** [lld] Whether the plan of a replacement consists of the installation alone. Called by the store and by growth. */
export function onlyInstalls(page: Source, entry: EntryKey): boolean {
    design();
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

/** [lld] Resolve the guard snapshot from the current cleanup entry. */
export function sampled(frame: mut<Frame>, guard: Guard): ExpressionId {
    design();
}
