/** [lld]
 * How a body uses the values of its expressions, found once for every target that writes one generic
 * body. A value that moves, ends, is lent, copied or compared has the same text for every argument. An
 * operand of a conversion, of arithmetic, of an order, of a text, of a type test, of a branch or of a
 * coalescing join has a text that follows from its native type.
 */
import { design } from "../../../design.js";
import type { PairIndex } from "../../../base/identity/pair-index.js";
import type { mut, uint32 } from "../../../platform/core.js";
import type { SelectedBody } from "../control/bodies.js";

/** [lld] The values of `given`: the value moves, a whole variable is copied, or a part of one is. */
export const movesValue: uint32 = 1;
export const copiesWhole: uint32 = 2;
export const copiesPart: uint32 = 3;

/** [lld] The values of `formed`: the text depends on the native type always, or unless the type is a text or a number. */
export const typedText: uint32 = 1;
export const typedEquality: uint32 = 2;

export class ValueUses {
    /** [lld] By body and expression: 1 if the value moves to a new owner, 2 if a copy of a whole variable does, 3 for any other copy. */
    given: PairIndex;
    /** [lld] By body and expression: 1 if the text depends on the native type, 2 unless the type is a text or a number. */
    formed: PairIndex;
    /** [lld] By body and expression. The return operand and each reachable operand that can deliver it are marked.
     * Follow the result of a prefix and both alternatives of conditional, coalescing and short-circuit expressions.
     * Exclude tests, prefix effects, call inputs and the initializer behind a returned local read.
     * The fact chooses no native representation. */
    returned: PairIndex;
    constructor() {
        design();
    }
    /** [lld] Record the operands of one selected body. */
    collect(this: mut<ValueUses>, body: SelectedBody): void {
        design();
    }
}
