/** [lld]
 * Owns: Intern sparse replay states and join differing occupancies by the slot’s own flag
 * Excludes: Traversing control flow or publishing flags
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type PlaceId } from "../../core/storage/place.js";
import { type ActionId, type Frame, type Route, type Work } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type mut, type uint32 } from "../../platform/core.js";

export const localDuty: uint32 = 1;
export const retainedDuty: uint32 = 2;
export const receiverDuty: uint32 = 3;
export const plainReceiver: uint32 = 4;
export const marker: uint32 = 5;
export const storageDuty: uint32 = 6;

export function positionOf(code: Verified, id: PlaceId, receiver: uint32 | null): SlotId | null {
    design();
}

export class Occupants {
    readonly width: uint32;
    valid: boolean;
    retained: uint32;
    readonly receiver: uint32 | null;

    constructor(code: Verified, count: uint32, receiver: SlotId | null) {
        design();
    }
    field(flag: uint32): uint32 {
        design();
    }
    compares(flag: uint32, first: uint32, second: uint32): boolean {
        design();
    }
    clears(cut: uint32, flag: uint32): boolean {
        design();
    }
    keeps(cut: uint32, slot: uint32): boolean {
        design();
    }
    scan(code: Verified, work: Work): boolean {
        design();
    }

    /** [lld]
     * Bind each presence flag to the same owner for replacement tests,
     * frame writes, guarded releases and loss actions. A conditional
     * replacement may be the only sample, even if there is no end.
     * Its occupied branch must name the root of the checked destination.
     * Reject conflicting owners, flags or initial states. Replay must
     * still match every published change at each visited start.
     */
    initial(this: mut<Occupants>, code: Verified, duties: Uint32Vector): uint32 {
        design();
    }
    ready(root: uint32, slot: uint32): boolean {
        design();
    }
    building(root: uint32, slot: uint32): boolean {
        design();
    }
    begin(this: mut<Occupants>, root: uint32, slot: uint32): uint32 {
        design();
    }
    plain(this: mut<Occupants>, root: uint32, slot: uint32, filled: boolean): uint32 {
        design();
    }
    quiet(root: uint32, slot: uint32): boolean {
        design();
    }
    narrow(this: mut<Occupants>, root: uint32, slot: uint32): uint32 {
        design();
    }
    held(root: uint32, slot: uint32): boolean {
        design();
    }
    hold(this: mut<Occupants>, root: uint32, slot: uint32, held: boolean): uint32 {
        design();
    }

    combine(this: mut<Occupants>, a: uint32, b: uint32, duties: Uint32Vector): uint32 {
        design();
    }
    saved(this: mut<Occupants>, root: uint32, duties: Uint32Vector, code: Verified, frame: Frame): boolean {
        design();
    }

    finished(this: mut<Occupants>, root: uint32, duties: Uint32Vector): boolean {
        design();
    }

    branch(this: mut<Occupants>, state: uint32, flag: uint32, yes: boolean): uint32 | null {
        design();
    }
    join(this: mut<Occupants>, a: uint32, b: uint32): uint32 {
        design();
    }

    drain(this: mut<Occupants>, code: Verified, cut: uint32, source: SlotId | PlaceId): void {
        design();
    }

    finishStart(this: mut<Occupants>, cut: uint32): void {
        design();
    }

    change(
        this: mut<Occupants>,
        root: uint32,
        slot: uint32,
        filled: boolean,
        cut: uint32 | null,
        conditional: boolean,
    ): uint32 {
        design();
    }
}

export class Rounds {
    fields: Uint32Vector;
    failures: IdList<Route>;
    tails: Uint32Vector;

    constructor() {
        design();
    }

    check(this: mut<Rounds>, code: Verified, states: Occupants, head: ActionId): boolean {
        design();
    }
}
