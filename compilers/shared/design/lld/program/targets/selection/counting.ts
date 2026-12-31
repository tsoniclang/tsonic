/** [lld]
 * Owns: Proof that a selected integer loop can be written as a half-open range.
 * Excludes: Native syntax and the decision to use the available form.
 * Require a fresh counter declared in the loop, strict comparison against
 * an invariant bound in the same integer domain and a single unit increment.
 * Exclude body assignments, other mutable acquisitions, retained references,
 * captures by reference and any change to the limit. Scope precludes a later
 * use and the strict bound precludes overflow. Keep the original control.
 */
import { design } from "../../../design.js";
import type { Child } from "../../../core/bodies/links.js";
import type { Loop } from "../../../core/bodies/statements.js";
import type { BindingRef, BodyStamp, ExpressionRef } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { ImplicitlyCopyable, uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";

export class CountedLoop implements ImplicitlyCopyable {
    /** [lld] Loop-local integer introduced by the initializer. */
    readonly counter: BindingRef;
    /** [lld] First value, evaluated before the end. */
    readonly start: ExpressionRef;
    /** [lld] Exclusive end, unchanged throughout the body. */
    readonly end: ExpressionRef;
    /** [lld] Exactly one, including the advance on continue. */
    readonly step: uint32;
    constructor(counter: BindingRef, start: ExpressionRef, end: ExpressionRef) {
        design();
    }
}

export class Counting {
    /** [lld] Index changes and mutable loans once per body containing a loop. */
    constructor(code: Verified) {
        design();
    }
    /** [lld] Return selected references only when the complete proof holds. */
    range(program: Program, code: Verified, owner: BodyStamp, loop: Loop<Child>): CountedLoop | null {
        design();
    }
}
