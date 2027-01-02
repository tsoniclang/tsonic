/** [lld]
 * Own the two loan requirements of a written definition. Finish the partition
 * first. Join corresponding binding positions and results in each routine
 * family. This includes receivers, parameters and captures. For a retained
 * static requirement join the receiver, corresponding formal parameters and
 * result of all selected direct implementations. Never join their unrelated
 * local variables. Use declaration identity, never a member spelling.
 *
 * Carry each new storage or borrowed-interface requirement to its lenders
 * along the selected loan graph and across those correspondences until
 * neither can change. Isolate the outside node. Keep the two bits separate.
 * A bit can only move from false to true. Neither bit can split or merge a
 * family again. No storage result feeds back into the partition.
 *
 * Retain only additions to the already closed selected requirements. Owners
 * have no loan. This does not change the selected lifetime, address, capture,
 * suspension, support, delivery, escape, replacement or cleanup of any value.
 * Join only positions of the written body. Verification may append private error slots to one application. These have no position in the other application.
 */
import { design } from "../../design.js";
import type { Result, Storage } from "./control/bodies.js";
import type { Written } from "./publication/written.js";
import type { uint32 } from "../../platform/core.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

export function familyLoans(program: Program, selected: Selection, written: Written): PairIndex {
    design();
}

/** [lld] The two independent bits for the selected application before the join. */
export function applicationLoan(place: Storage | Result): uint32 {
    design();
}
