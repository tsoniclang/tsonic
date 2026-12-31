/** [lld]
 * Owns: What a written value may depend on: ORIGIN02
 * Data and work: A field promising no loans also excludes hidden loans.
 *   Require independence at the source of an opaque input through the
 *   ordinary retention check. A direct loan has no such discharge.
 * Excludes: Inference of origins in a signature
 */

import { design } from "../../design.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Ledger } from "./access.js";
import { Entry, type Reached } from "../state/entries.js";
import type { Cells } from "../state/inside.js";
import { type SupportId } from "../state/supports.js";

export class Origins {
    constructor() {
        design();
    }

    /** [lld]
     * Reject a store into a borrowed value if the loan or a cell on the way
     * comes from that same borrowed container. Compare the nearest enclosing
     * dereferences. Keep unrelated external backing and return checks distinct.
     */
    admits(ledger: mut<Ledger>, call: Installation, place: Reached, cells: Cells, position: uint32): Admission {
        design();
    }

    prepare(this: mut<Origins>, ledger: mut<Ledger>, result: SlotId): void {
        design();
    }
}

export class Admission implements ImplicitlyCopyable {
    private readonly rank: uint32;

    constructor(rank: uint32) {
        this.rank = rank;
    }

    same(other: Admission): boolean {
        design();
    }
}

export const admissionFits = new Admission(0);
export const admissionIndependent = new Admission(1);
export const admissionInternal = new Admission(3);

export class Installation implements ImplicitlyCopyable {
    readonly entry: Entry;
    readonly returned: boolean;
    readonly direct: boolean;

    constructor(entry: Entry, returned: boolean, direct: boolean) {
        design();
    }
}

export function settled(ledger: mut<Ledger>, support: SupportId, place: Reached): SupportId {
    design();
}
