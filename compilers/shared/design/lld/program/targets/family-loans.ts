/** [lld]
 * Take the union of failure at reachable direct witnesses
 * of each retained requirement. Identify one open requirement by its
 * contract and member. A total witness cannot clear an earlier failure.
 * Never feed this contract into source checking or a closed call.
 *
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
import type { RequirementKey } from "../../core/storage/key.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

/** [lld]
 * The open declaration and the call within one solved family have
 * different scopes. Record both facts together, from each failing witness.
 * A family containing only total calls does not gain a failure route
 * because some other family calls the same member.
 */
export class RequirementFailures {
    constructor() {
        design();
    }
    include(this: mut<RequirementFailures>, key: RequirementKey, family: uint32, position: uint32): void {
        design();
    }
    member(key: RequirementKey): boolean {
        design();
    }
    call(family: uint32, position: uint32): boolean {
        design();
    }
}

export function familyLoans(
    program: Program,
    selected: Selection,
    routines: Uint32Vector,
    failures: mut<RequirementFailures>,
): PairIndex {
    design();
}

/** [lld]
 * What one application alone stores, before joining: bit 1 a loan, bit 2 an
 * interface loan. A target that keeps a second body per physical form groups
 * by this answer. Representatives gives the joined answer of a shared body.
 */
export function applicationLoan(place: Storage | Result): uint32 {
    design();
}
