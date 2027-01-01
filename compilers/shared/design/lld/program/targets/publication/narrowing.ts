/** [lld]
 * Owns: Relating a payload projection to the decision that proved its alternative.
 * Excludes: Changing access, selecting native patterns or introducing storage.
 */
import { design } from "../../../design.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { Narrowing } from "../control/bodies.js";
import type { Observations } from "../control/observations.js";

/** [lld]
 * Index the enclosing choices and their single continuing outcomes once per body.
 * Statement sequences preserve a proof from an exiting sibling. Link an
 * ordinary loop's initializer, body and step and a traversal's body to the
 * enclosing loop without adding an outcome. Only a decision required before
 * entering the loop on an unchanged subject can survive this link. The same
 * storage must remain stable across every back edge. Do not infer an outcome
 * at the header or after the loop from its test, a continue or one iteration.
 * Enter the body of a protected statement from its enclosing statement
 * without adding a decision. Retain only a proof over the same stable
 * subject. Stop at a handler, finalizer or other shared destination.
 * Decisions made in a protected body cannot reach its siblings or the
 * continuation. A handler or finalizer can establish its own proof.
 */
export class Narrowings {
    constructor(view: Observations) {
        design();
    }

    /** [lld]
     * Prove this ArmValue on its enclosing path. From the nearest decision
     * outwards, each other alternative must be excluded by a required
     * outcome. Never exclude the selected alternative. Return the nearest
     * contributing decision with its original polarity. Ignore unrelated
     * tests and tests without a decision point.
     *
     * For true AND and false OR, both operands have the required outcome.
     * Either operand can therefore exclude an alternative. For false AND
     * and true OR, one operand can decide the result alone. Require both
     * operands to exclude the alternative for that outcome. Negation
     * inverts the required outcome while preserving the decision.
     *
     * Use closed type tests and null comparisons on the same unchanged
     * binding and fixed field positions. Two checked paths may traverse
     * the same selected union alternative. Require the same arm type and
     * the same base at each step. Reject any change to that base or its
     * contents, captured or suspended storage and computed selectors.
     * A fact holds only on the established path. It permits no test
     * omission or change of access.
     */
    at(view: Observations, id: ExpressionRef): Narrowing | null {
        design();
    }
}
