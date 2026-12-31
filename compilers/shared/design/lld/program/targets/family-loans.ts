/** [lld]
 * In joined mode own the two may requirements of a written definition. Finish the partition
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
 */
import { design } from "../../design.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./control/select.js";

export function familyLoans(program: Program, selected: Selection, routines: Uint32Vector): PairIndex {
    design();
}
