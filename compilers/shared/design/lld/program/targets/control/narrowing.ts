/** [lld]
 * Owns: Relating a payload projection to the decision that proved its alternative.
 * Excludes: Changing access, selecting native patterns or introducing storage.
 */
import { design } from "../../../design.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { Narrowing } from "./bodies.js";
import type { Observations } from "./observations.js";

/** [lld]
 * Index the enclosing choices and their single continuing outcomes once per body.
 * Statement sequences preserve a proof from an exiting sibling. A loop, handler
 * or shared destination cannot acquire a proof from one of its arrivals alone.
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
     * binding and fixed field positions. Reject unstable, captured or
     * suspended storage and computed selectors. A fact holds only on the
     * established path. It permits no test omission or change of access.
     */
    at(view: Observations, id: ExpressionRef): Narrowing | null {
        design();
    }
}
