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
     * Return the nearest sufficient decision for this ArmValue. Include both
     * children of an AND known true or an OR known false. Negation inverts
     * the required truth, not the identity of the decision. Use the checked
     * binding and fixed field positions of an unchanged place. Exclude other
     * alternatives using closed type tests or a null comparison. Reject
     * unstable, captured or suspended storage and computed selectors.
     */
    at(view: Observations, id: ExpressionRef): Narrowing | null {
        design();
    }
}
