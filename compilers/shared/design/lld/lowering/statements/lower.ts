/** [lld]
 * Owns: Typed body traversal, scopes, returns and body construction
 * Excludes: Syntax
 *
 * Resolve direct destinations once at the start of an open pattern.
 * At the declaration step register the already acquired identity. Emit
 * no second statement, transfer or write for the same binding.
 */

import { design } from "../../design.js";
import { Range } from "../../typing/context/requests.js";
import { type Fragment } from "../frame/required.js";
import type { Arena } from "../../base/identity/arena.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { Body } from "../../core/bodies/body.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type TypedBody, type TypedRows } from "../../typing/rows/body.js";
import { Arrows } from "../expressions/closures.js";
import { type Targets } from "../frame/frame.js";

/** [lld] Share the arrow numbering and resolved targets of the same checked input throughout lowering. */
export class LoweringInputs {
    readonly arrows: borrow<Arrows, arrows>;
    readonly targets: borrow<Targets, targets>;

    constructor(arrows: Arrows, targets: Targets) {
        design();
    }
}

/** [lld]
 * Allocate a fresh identity for the fragment and each enclosed arrow.
 * The whole group borrows the same targets from the lowering inputs.
 * Each arrow keeps its own capture environment and request range.
 * Open the root even for a constant result. A folded result retains the
 * constant and the required earlier effects, never a discarded evaluation.
 */
export function operand(
    stamps: mut<BodyStamps>,
    fragment: Fragment,
    inputs: LoweringInputs,
    constants: mut<Arena<Constant>>,
    reports: mut<Reports>,
): List<Body> | null {
    design();
}

/** [lld]
 * Collect arrow identities only. An occurrence is created by the visit
 * that forms a function value, independently of the arrow body numbering.
 */
export function gather(rows: TypedRows, range: Range, found: mut<Arrows>): void {
    design();
}

/** [lld] Assign closure positions for the committed typing round. */
export function arrowsOf(rows: TypedRows, first: uint32): Arrows {
    design();
}

/** [lld]
 * Borrow one set of resolved targets for the body group, including the
 * constant range and all nested arrows. Give each arrow its own stamp,
 * captures and request range.
 * Start an independent frame per body and nested arrow. Build the root
 * sequence around prologue, written statements and any fallthrough. Keep
 * nested scopes, absent alternatives and empty written blocks distinct.
 * When installation checking has refused a store and requires independent
 * constructor diagnostics, lower that statement as an empty block. It has
 * no evaluation or write. Keep the statement position even in a single
 * arm so the remaining paths still undergo ordinary field checks.
 * Open each branch before its test. Suspend its occurrence along with the
 * iterative branch stack and close it only when both children are available.
 * When a branch or switch key installs a truth value outside the test's
 * scope, pass that Install as Child.take. The child retains Test as its
 * decision after the evaluation scope has ended. Use Test for both only
 * when the statement consumes the predicate directly.
 * Keep each SwitchChoice as one Choose. Evaluate the subject once, passing
 * the retained value into each checked key in label order. Only a miss
 * continues to a later key. Each key owns its decision. Empty final keys
 * mean default. For labels sharing a default, miss references that same
 * arm body. Save the subject in a loan temporary at subject.take. Its
 * last use is the last reached key, so it need not pin the subject in
 * the body. Join the answers of grouped keys before entering their one
 * body. Retain that joint Test alone as Arm.decision even for computed
 * keys. A direct key keeps its own decision. An exhaustive last arm
 * without a joint test has null here however many keys it evaluates.
 * For each constant arm record exactly the phases added on the
 * open Choose while lowering its keys and their joint decision. Include
 * the staging writes and key scope exits. Finish this list before the
 * guard or body. The final clause is exhaustive by typing. Keep its tests in
 * order and enter its body without an additional fallthrough path.
 * A conditional chain stays a Branch.
 * Keep initializer, test position, step and destinations on each loop.
 * Keep the Leave returned by guard as Loop.exhausted with its pre-test
 * or post-test. Without a repeated predicate both fields are null.
 * A non-returning test runs as an evaluation at its original position.
 * It replaces both successors of a branch, the body of a pre-test loop
 * or the decision after a post-test loop body. No choice follows it.
 * A protected region includes its handler binding, finalizer and after point.
 * Set leavesFinalizer and all three Protected.offers flags to false.
 * Only selection has the reachable transfers and offers.
 * Record Protect at Enter of that region, before any child runs. Its
 * Complete point is the continuation after the handler and finalizer.
 * Each explicit departure owns its reason, even if it has no cleanup.
 * Keep the Leave emitted at the departure on the exiting statement.
 * Keep the point returned by install for the staged return value before
 * this departure. A bare return never adds a staging write.
 * Use the result of jump for break and continue. Keep the same rule
 * for synthesized returns. Where there is a payload its take and the
 * exit operation share one Leave. Await and Yield
 * link to the suspension point of the very Wait or Offer that owns them.
 * If the operand of return, throw or yield never returns, retain only
 * its evaluation at the written position. Use Evaluate with no transfer,
 * Leave or suspension. This includes a return superseded by a finalizer.
 * A void expression that completes normally can still return from a void body.
 * For a group with a loop test, switch key or guard, provide a boolean ScalarConstant
 * of each truth value in this group's range. Reuse the first matching value or append
 * each missing literal once, including for predicates in nested arrows and operand groups.
 * Formation cannot know which tests will remain after substitution. Selection uses only
 * the literals required by the choices that survive with a known answer.
 * Return no bodies on a failed group. Each successful builder seals once.
 */
export function lower(
    stamps: mut<BodyStamps>,
    body: TypedBody,
    inputs: LoweringInputs,
    constants: mut<Arena<Constant>>,
    reports: mut<Reports>,
): List<Body> | null {
    design();
}
