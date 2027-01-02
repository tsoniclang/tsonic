/** [lld]
 * Ask the same question about a displaced part as the ownership walk did,
 * including any joined failure of that exact place.
 * A shortening operation releases the elements still in its range in descending order.
 * Retain the failure continuation when the element or any joined use can fail there.
 * For every joined replacement with both vacancy and presence reserve the subject flag
 * before building actions. Observe it at the owning start even if the old value has no release.
 * Owns: `Facts` from the journal, with a flag for each subject that a list asks for.
 * Before emitting actions collect roots that live through a pause. For
 * each destination in those roots combine the checked states across all
 * entries of that operation. Use FirstStore or Occupied when definite.
 * Reserve the subject's flag for Conditional, including plain releases,
 * before emitting changes for any store, move or installation. Sample it
 * at each replacement before the new value is installed.
 * Excludes: Decisions
 */

import { design } from "../../design.js";
import { type Facts, type Outcome } from "../../core/bodies/verified.js";
import { Slot } from "../../core/storage/slot.js";
import { type mut, type owned } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Fallible } from "../obligations/fallible.js";
import { NewPlace } from "../places/journal.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Holdings, Records } from "../places/records.js";
import type { UseEvidence } from "../places/chains.js";
import { WorkAt } from "./sections.js";
import type { Survivors } from "./suspension.js";

export function planPublication(records: mut<Records>, held: mut<Holdings>, reports: mut<Reports>): WorkAt | null {
    design();
}

export class Publication {
    homes: List<Slot>;

    constructor(
        records: Records,
        work: owned<WorkAt>,
        facts: mut<Facts>,
        fallible: mut<Fallible>,
        rights: mut<UseEvidence>,
    ) {
        design();
    }

    /** [lld]
     * Record the guard use for every transfer sharing an end, including
     * those that reuse its previously allocated action.
     * Bind the fieldless receiver that the root statement opens at body entry.
     * For each completed direct receiver write take the proof from its own
     * settled point. Preserve the conditional case under that same start when
     * some visits were already whole. Fieldless entry is unconditional. Neither
     * evaluation failures nor replacement starts carry that proof.
     * For each reached write, union priorWrite of Replacement.before
     * across its settled starts. Include trivial types and installs after
     * failed ends. FirstStore answers only whether there is an old occupant.
     * A move followed by a refill can have both FirstStore and a prior write.
     */
    run(this: mut<Publication>, survivors: Survivors, outcomes: List<Outcome>): boolean {
        design();
    }

    finish(this: owned<Publication>): List<NewPlace> {
        design();
    }
}
