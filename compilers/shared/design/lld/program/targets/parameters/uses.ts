/** [lld]
 * How a body uses the values of its expressions, found once for every target that writes one generic
 * body. A value that moves, ends, is lent, copied or compared has the same text for every argument. An
 * operand of a conversion, of arithmetic, of an order, of a text, of a type test, of a branch or of a
 * coalescing join has a text that follows from its native type.
 */
import { design } from "../../../design.js";
import type { PairIndex } from "../../../base/identity/pair-index.js";
import type { SelectedBody } from "../control/bodies.js";

export class ValueUses {
    /** [lld] By body and expression: 1 if the value moves to a new owner, 2 if a copy of a whole variable does, 3 for any other copy. */
    given: PairIndex;
    /** [lld] By body and expression: 1 if the text depends on the native type, 2 unless the type is a text or a number. */
    formed: PairIndex;
    constructor() {
        design();
    }
    /** [lld] Record the operands of one selected body. */
    collect(body: SelectedBody): void {
        design();
    }
}
