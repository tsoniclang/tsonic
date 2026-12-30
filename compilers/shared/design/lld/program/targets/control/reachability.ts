/** [lld]
 * Owns: Occurrence entry, reached phase coverage, eager task boundaries and crossed finalizers in selected control.
 * Excludes: Computing operation outcomes, individual departures and native layout.
 */
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { ClosingId, RouteId, Start, StartId } from "../../../core/bodies/release.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { LoopId } from "../../../core/storage/marks.js";
import type { mut, uint32 } from "../../../platform/core.js";
import type { Outline } from "../../rows/outline.js";
import type { Occurrence, Point, StatementRef } from "../../../core/bodies/structure.js";
import type { List } from "../../../platform/list.js";
import type { Actions } from "./exits.js";
import type { Landings } from "./signals.js";
import type { Observations } from "./observations.js";

/** [lld]
 * Index entry once per selected body. A reached operation witnesses
 * entry of its occurrence and all enclosing operands up to the owning
 * statement, even when a later operation or the result never arrives.
 * Include all operations to distinguish exclusion from absence.
 * The root is entered on invocation. A statement without proof work
 * shares the control position of the next statement in its sequence.
 * For an operand without proof work use its evaluation position.
 * A conditional arm, short-circuit right side, coalescing fallback
 * or conditional store value needs a possible corresponding decision
 * in at least one context. Never infer that choice from a literal.
 */
export class Reachability {
    /** [lld] Use verified operation links, operand ownership and selected answers. */
    constructor(view: Observations, blocks: Outline) {
        design();
    }

    /** [lld] Return entry before any child. No completion or result is required. */
    entered(node: Occurrence): boolean {
        design();
    }

    /** [lld]
     * One mark per phase in occurrence order. A linked phase is reached
     * exactly when some linked operation is reached. An unlinked phase
     * needs a continuing prefix and every required child accepted there.
     * Use verified completion, never the declared result type. Propagate
     * a missing result through Child.take, leaving earlier work intact.
     * An alternative alone cannot block its join. Use the checked decision.
     * A later reached operation witnesses its own path independently.
     */
    phases(view: Observations, node: Occurrence, count: uint32): Uint32Vector {
        design();
    }

    /** [lld] Resolve the verified loop for an arrival or a finalizer crossing. */
    loop(id: LoopId): OperationId {
        design();
    }

    /** [lld] Mark every crossed finalizer on a possible originating leave. Stop at an internal loop. */
    cross(this: mut<Reachability>, view: Observations, blocks: Outline, start: Start): void {
        design();
    }

    /** [lld]
     * Mark every containing protected part of a reached Yield at an offer's
     * suspension point, including outer regions. Stop on the first already
     * marked block. Use the original child sequence, with false for absence.
     */
    offers(part: StatementRef | null): boolean {
        design();
    }

    /** [lld] Whether any reached leave displaces this finalizer's saved transfer. */
    leaves(finalizer: StatementRef | null): boolean {
        design();
    }
}

/** [lld] Identify the checked protected statement for a handler, finalizer or crossing. */
export function protect(view: Observations, id: OperationId): StatementRef {
    design();
}

/** [lld] Test the recorded phase at the supplied occurrence. */
export function proofOnly(code: Verified, point: Point): boolean {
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

/** [lld] A protected body finishes at its after point. Other operations finish at their linked point. */
export function completionPoint(code: Verified, id: OperationId): Point {
    design();
}

/** [lld]
 * For a suspending Task publish the last straight boundary that every
 * continuing activation reaches before it can suspend. Follow evaluation
 * order through scopes and operands. Pass a complete control statement
 * or decision when no reached operation inside can suspend. Include all
 * its reached branches, loop rounds, handlers and finalizers in the
 * input-use proof. Stop before the first possible wait on the straight
 * path or the first control region or decision enclosing a possible
 * suspension. Do not split a loop at a particular iteration.
 * In f(g(p), await h(), k()) run g(p) and h() before the boundary. In
 * const n = p.x followed by if (flag) await h(), stop after n, before
 * the branch. Never take a boundary from one arm alone. Check remaining
 * verified uses including through backing places. An independent copy
 * does not extend the input loan. Leave the boundary absent if the
 * continuation still requires any non-static input.
 */
export function taskPrefix(view: Observations): StatementRef | Point | null {
    design();
}

/** [lld] Return the pending close points from innermost to outermost in the selected body. */
export function closings(view: Observations, first: ClosingId | null): List<Point> {
    design();
}

/** [lld] A resumed transfer with no work of its own has no local prefix before its saved route. */
export function prelude(code: Verified, id: StartId, route: RouteId): boolean {
    design();
}

/** [lld] A failure start is available exactly when its selected operation can fail. */
export function selectedStart(view: Observations, start: Start): boolean {
    design();
}

/** [lld]
 * Select reachable waits and the work belonging to their continuations.
 * Seed with the published starts outside waits. Use the same failure
 * decision as the outcome, follow linked continuations, saved destinations
 * and action chains including selected failed ends. A start inside a wait
 * depends on that wait. A catch block is entered only from a selected
 * arrival in its surrounding context. Its normal completion cannot
 * create a finalizer case by itself. A cycle cannot make itself reachable.
 * Index the reachable cases by the original checked wait identity.
 */
export function selectedWaits(view: Observations, actions: Actions, landings: Landings): Uint32Vector {
    design();
}
