/** [lld]
 * For an end on a part, consult the joined duty of the displaced place.
 * A root loan and the value it points at have separate duties.
 * For a selected written body take the joined answer for the range at its bounds.
 * Retain a failure route if any member can fail there. The proof must admit it.
 * Keep a clone failure on the invocation. Never infer it from a range release.
 * In a written proof retain possible cleanup of removed elements of an
 * open collection until a concrete element supplies its end.
 * A conditional replacement uses the destination flag even if its old value needs no end.
 * Owns: Project each exit's retained actions, guard samples and observable changes
 * Use the verified completion and replacement points to place each change
 * once. Compare the retained changes together with the actions they guard.
 * Keep the verified static end of a written parameter even where the
 * selected closed witness has no work. Follow its verified failure path.
 * Excludes: Deciding occupancy or inventing additional transfers
 */

import type { Id } from "../../../base/identity/id.js";
import { design } from "../../../design.js";
import { IdList } from "../../../base/identity/list.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import {
    type ActionId,
    type Context,
    Flag,
    FlagChange,
    type Range,
    type RemainingPartsId,
    type Start,
    type StartId,
} from "../../../core/bodies/release.js";
import type { BodyStamp, Point, ScopeRef } from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { FrameOccupancy, Guard } from "./events.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { type PlaceId } from "../../../core/storage/place.js";
import { type borrow, type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";
import { type TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";

export type Retained = TypeId | PlaceId | RemainingPartsId | ActionId;

/** [lld]
 * Read the released element of the checked operation bounding this range.
 * Use it both for selected end effects and for the element in the plan.
 * The collection slot still identifies the storage that holds the range.
 */
export function rangeElement(program: Program, code: Verified, live: Range): TypeId {
    design();
}

/** [lld] The selected failure of the release, independent of the invocation. */
export interface RangeEffects {
    rangeFails(id: OperationId): boolean;
}

/** [lld] Use the body number of this selection for slot-specific decisions.
 * Only a written body needs the joined range answers from its checked members. */
export class ActionScope {
    readonly selected: borrow<Facts, selected>;
    readonly number: uint32;
    readonly ranges: borrow<RangeEffects | null, ranges>;
    constructor(selected: Facts, number: uint32, ranges: RangeEffects | null) {
        design();
    }
}

/** [lld]
 * Treat the frame occupancy guard as an additional root of change demand
 * only in an explicit frame selection. Do not add an end action for it.
 */
export class Actions {
    constructor(program: Program, code: Verified, kept: List<Retained>, scope: ActionScope | null) {
        design();
    }

    /** [lld]
     * Classify using the selected end supplier, effect and duty before native
     * retention. For EndRemaining of a range use the duty, visibility
     * and failure of its element. Whole values keep their own type.
     * A required install or observable end survives every layout.
     * A closure with no observable end of its own or of any selected
     * capture contributes no observable end. A retained environment alone is
     * not an end effect. Preserve required guard changes independently.
     * Only physical work can become ReleaseStorage or a storageOnly EndValue.
     */
    semantic(id: ActionId): boolean {
        design();
    }

    work(id: ActionId): boolean {
        design();
    }
    fails(id: ActionId): boolean {
        design();
    }
    suffix(id: ActionId): boolean {
        design();
    }
    /** [lld] An unobserved change demands neither its unless test nor its arm. */
    reads(flag: uint32): boolean {
        design();
    }
}

/** [lld]
 * Return Store.replace or Update.replace only for its exact install point.
 * An earlier conversion can itself install a staging value in that statement.
 * Its write keeps its own completion and cannot displace the destination.
 */
export function replacementAt(code: Verified, point: Point): Point | null {
    design();
}

/** [lld] Match both the waiting and closing identities of the start, including absence. */
export function arrives(start: Start, at: Context): boolean {
    design();
}

/** [lld] Return the unique completion matching both the operation and its waiting and closing context. */
export function completed(code: Verified, op: OperationId, at: Context): StartId | null {
    design();
}

/** [lld]
 * A plain initialization has just the non-failing Install of this
 * write, no crossed scope and one possible completion in the same wait
 * and close context. A staging slot may already be occupied on a loop
 * back edge. Treat that write the same way if the installation makes
 * no guard change. Occupancy alone requires no work on the old value.
 * Preserve every displaced end and every change on reuse. For a first
 * write carry the installation changes to completion in verified order
 * with their pre-change snapshot. Keep the distinct Store or Update
 * destination identified by replacementAt separate in every case.
 * Never publish both paths for the same installation.
 */
export class Initializations {
    constructor(code: Verified) {
        design();
    }

    /** [lld] The exact completion owning this start or action, or null for a separate replacement. */
    owner(at: StartId | ActionId): StartId | null {
        design();
    }
}

/** [lld]
 * Flags owns the answer for every target. Retain the initial value of
 * each sampled guard. Publish a change only for a retained guard and
 * only if verification has not proved that write unobserved. Place it
 * once at its supplied completion or its separate start or action.
 * The snapshot precedes the changes it guards. A final clear cannot
 * justify itself by the test that selected its end.
 */
export class Flags {
    constructor(code: Verified, actions: Actions, initial: Initializations) {
        design();
    }

    flags(scope: ScopeId): borrow<IdList<Flag>, this> {
        design();
    }

    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> {
        design();
    }
}

/** [lld]
 * Compare verified cleanup paths by effect. Distinct ends may prove the
 * same ordered release of the same place. Compare scope boundaries,
 * guards and changes, both successor paths and the residual work and
 * destination on failed cleanup. Equal installations require the same
 * verified write, with each arm checked by the installation owner.
 * Compare retained guard changes in verified order at each start, action
 * and failed end, including the guard on which a write depends.
 * Refuse sharing on uncertain equality.
 */
export function sameExit(code: Verified, failed: Uint32Vector, flags: Flags, left: StartId, right: StartId): boolean {
    design();
}

/** [lld]
 * Compare the outward transfer of two starts at the same explicit leave
 * or verified failure edge. Follow each newly entered finalizer through its saved
 * transfer. Require the same payload, protect operations and destination
 * with no incoming wait or close surviving the transfer.
 */
export function sameEscape(code: Verified, left: StartId, right: StartId): boolean {
    design();
}

/** [lld] Map a lexical scope and its guards to this selected body once. */
export function lexical(code: Verified, owner: BodyStamp, id: ScopeId): ScopeRef {
    design();
}

export function bit(code: Verified, owner: BodyStamp, id: Id<Flag>): Guard {
    design();
}

/** [lld]
 * Translate one verified replacement for the linked write into the
 * corresponding certainty or scoped presence guard. Share this answer
 * across the store, the update and their cleanup installations.
 */
export function frameOccupancy(code: Verified, owner: BodyStamp, points: PointUses, at: Point): FrameOccupancy | null {
    design();
}

/** [lld] Test the recorded phase at the supplied occurrence. */
export function proofOnly(code: Verified, point: Point): boolean {
    design();
}

/** [lld]
 * Publish separation before the named old-value observation when the
 * verified conflicting access is the proof loan of an update destination.
 * Both Update and a Store with a saved operand have this observation.
 * There is no intervening evaluation. Retain every other linked point,
 * including the proof head that belongs to the rounds of a loop.
 */
export function separationPoint(code: Verified, id: OperationId): Point {
    design();
}

/** [lld] A protected body finishes at its after point. Other operations finish at their linked point. */
export function completionPoint(code: Verified, id: OperationId): Point {
    design();
}
