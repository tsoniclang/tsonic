/** [lld]
 * Compare two selections from the same retained template. Positions are local to each
 * body. The source stamp supplies corresponding syntax and ordering. Require the same
 * selected storage, argument delivery, control outcomes and static dispatch under the
 * current partition. Reject missing correspondence and unsupported rows. Leave the cleanup
 * out: it follows from the types at the same places (HLD output, Storage and operations).
 * Cover each selected kind by narrowing to a typed last case. A new variant must require
 * a decision before this comparison compiles. Compare projection paths, construction
 * parts, order of effects, arms and installations, narrowing witnesses, fixed numeric
 * domains and checked operations. Preserve the selected action and memory orders.
 * Compare callback suppliers on retained inputs and on inputs of loan projections.
 * A machine operation with neither use of an input can ignore that supplier set
 * only when both invocations agree. Keep all operation, mode and effect checks.
 * List operations take their element from the corresponding receiver. A resize with
 * an implicit clone needs a call correspondence. Keep it concrete without one.
 *
 * Match a varying union only when every arm has a unique correspondence in
 * each substitution. Retain nominal and union layout groups at every depth.
 * A type argument having a release obligation is not an action. Compare the
 * selected cleanup and keep explicit finishing protocols separate.
 * In joined mode omit stored and borrowed-interface requirements from
 * equality. Join them once per solved partition in familyLoans. In exact
 * mode require both requirements to agree on corresponding bindings,
 * results and selected requirement signatures including the receiver.
 * A different loan convention on a witness splits its generic callers.
 * Keep every capture,
 * suspension, backing and escape comparison exact.
 * The read-only input proof grants a shortcut at a direct call of that
 * selected instance only. It does not change the written callee. Compare
 * every selected handoff, including a changed operand save, independently.
 * Direct witnesses for the same retained interface requirement may differ.
 * Compare the open contract and substitution at the call occurrence. Keep
 * all effects exact except a differing failure effect only for that requirement, with a checked
 * direct propagation path on the failing side and no path on the other.
 * Compare every remaining entry and reference in template order.
 * Keep routine signatures and ordinary call effects exact. Keep
 * ordinary direct calls dependent on the callee group and reject dynamic,
 * scalar or missing witnesses. An external function never witnesses an open
 * requirement. Two calls that select the same closed external function agree.
 *
 * A tag test may select the same unique arm of a corresponding open
 * union. The projection must select the same arm as its paired result.
 * Keep unconstrained tests and proofs with no retained arm separate.
 * Inject an exact retained absence or nominal member into its own
 * corresponding union. Require the same operand handoff and no numeric
 * conversion or interface delivery. A closed match alone does not suffice.
 * A type test, cast or comparison must not turn a closed specialization into a generic
 * capability. Keep runtime witnesses, delivery adapters, indirect or captured calls and
 * resumption frames concrete when their original obligations cannot be reconstructed.
 * A changed operand save or a different exit is enough to retain a concrete copy.
 */
import type { borrow } from "../../platform/core.js";
import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { TypeId } from "../../types/rows/type-rows.js";

/** [lld]
 * Fix the selected program, source correspondence and loan policy once.
 * A refinement may only change the two partitions compared under this scope.
 */
export class DefinitionScope {
    readonly program: borrow<Program, program>;
    readonly selected: borrow<Selection, selected>;
    readonly sources: Uint32Vector;
    readonly joinLoans: boolean;

    constructor(program: Program, selected: Selection, joinLoans: boolean) {
        design();
    }
}

export class Comparison {
    constructor(scope: DefinitionScope, layouts: Uint32Vector, routines: Uint32Vector) {
        design();
    }
    layout(first: TypeId, second: TypeId): boolean {
        design();
    }
    routine(first: InstanceId, second: InstanceId): boolean {
        design();
    }
}
