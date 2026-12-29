/** [lld]
 * Owns: Entry of a statement or expression in selected control.
 * Excludes: Normal completion, individual departures and native layout.
 */
import { design } from "../../../design.js";
import type { Occurrence } from "../../../core/bodies/structure.js";
import type { Observations } from "./observations.js";

/** [lld]
 * Index entry once per selected body. A reached operation witnesses
 * entry of its occurrence and all enclosing operands up to the owning
 * statement, even when a later operation or the result never arrives.
 * Distinguish an excluded operation from the absence of operations.
 * The root is entered on invocation. A statement without proof work
 * shares the control position of the next statement in its sequence.
 * For an operand without proof work use its evaluation position.
 * A conditional arm, short-circuit right side, coalescing fallback
 * or conditional store value needs a possible corresponding decision
 * in at least one context. Never infer that choice from a literal.
 */
export class Reachability {
    /** [lld] Use verified operation links, operand ownership and selected answers. */
    constructor(view: Observations) {
        design();
    }

    /** [lld] Return entry before any child. No completion or result is required. */
    entered(node: Occurrence): boolean {
        design();
    }
}
