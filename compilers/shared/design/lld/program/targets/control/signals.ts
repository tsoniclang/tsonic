/** [lld] Assign verified signals to the semantic point responsible for their effects. */
import { design } from "../../../design.js";
import type { StartId } from "../../../core/bodies/release.js";
import type { Point } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { Outline } from "../../rows/outline.js";
import type { Actions } from "./exits.js";

/** [lld] Index lexical exits once per body by their verified scope. */
export class SignalOwners {
    constructor(code: Verified) {
        design();
    }

    /** [lld]
     * On normal exit from a lexical sequence use its fallthrough. A departing
     * return, throw, break, continue, failure or close keeps its own signal.
     * A completed loop leaves its initializer or traversal storage at
     * onBreak. A traversal round ends the delivered item at onContinue.
     * Resolve both from the actual crossed scope and its owning loop.
     * The empty back edge has no work and cannot replace either exit.
     * An empty delegation step resumes the offer independently of the next
     * request. Refuse ambiguous owners and observable work on ProofOnly.
     */
    point(code: Verified, actions: Actions, id: StartId, linked: Point, outline: Outline): Point | null {
        design();
    }
}

/** [lld] Include installs, ends and every candidate release of retained storage on this continuation. */
export function carriesWork(code: Verified, actions: Actions, id: StartId): boolean {
    design();
}

/** [lld]
 * Check the reverse direction for every reached operation. Require its actual
 * completion and failure signals. Reject calls, writes and fallible checks
 * at a proof-only point, including in a body with no outward failure.
 */
export function coversSignals(code: Verified): boolean {
    design();
}
