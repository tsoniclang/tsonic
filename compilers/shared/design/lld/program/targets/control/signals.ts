/** [lld] Assign verified signals to the semantic point responsible for their effects. */
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { ActionId, Context, RouteId, StartId, WaitingId } from "../../../core/bodies/release.js";
import type { Child } from "../../../core/bodies/links.js";
import type { Loop } from "../../../core/bodies/statements.js";
import type { Point } from "../../../core/bodies/structure.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { borrow, ImplicitlyCopyable, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Outline } from "../../rows/outline.js";
import type { Flags } from "./flags.js";
import type { Actions } from "./exits.js";

/** [lld]
 * Return Store.replace or Update.replace only for its exact install point.
 * An earlier conversion can itself install a staging value in that statement.
 * Its write keeps its own completion and cannot displace the destination.
 */
export function replacementAt(code: Verified, point: Point): Point | null {
    design();
}

/** [lld] Index lexical exits once per body by their verified scope. */
export class SignalOwners {
    /** [lld] Reject distinct lexical owners for a scope. Empty arms referring to the root do not own it. */
    readonly valid: boolean;

    /** [lld] Look up Sequence.enter by the same verified scope used to resolve lexical exits. */
    enter(code: Verified, scope: ScopeId): Point | null {
        design();
    }

    constructor(code: Verified) {
        design();
    }

    /** [lld]
     * On normal exit from a lexical sequence use its fallthrough. A departing
     * return, throw, break, continue, failure or close keeps its own signal.
     * A completed loop leaves its initializer or traversal storage at
     * onBreak. A traversal round ends the delivered item at onContinue.
     * Resolve both from the actual crossed scope and its owning loop.
     * The empty back edge has no work and cannot replace either exit.
     * A protected statement completes at Protected.after. Its enter
     * point starts the body and cannot also signal normal resumption.
     * Resume an offer in the body before completing its traversal round.
     * Refuse ambiguous owners and observable work on ProofOnly.
     * Before resolving a scope exit, refuse a private loan or move with actions
     * or flag changes of its own. Use the same Actions and Flags that
     * supply the selected continuation.
     */
    point(code: Verified, actions: Actions, flags: Flags, id: StartId, linked: Point, outline: Outline): Point | null {
        design();
    }
}

/** [lld] Include installs, ends and every candidate release of retained storage on this continuation. */
export function carriesWork(code: Verified, actions: Actions, id: StartId): boolean {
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

/** [lld] A signal group records exactly one origin per applicable way in a single context. */
export class AlternativesAt {
    readonly first: StartId;
    completed: StartId | null;
    failed: StartId | null;
    left: StartId | null;
    yes: StartId | null;
    no: StartId | null;
    exhausted: StartId | null;
    closed: StartId | null;
    replacement: StartId | null;
    /** [lld]
     * Preserve a single receiver completion even when a later internal completion
     * supplies the continuation at that phase. Reject duplicate or misplaced marks.
     */
    completesReceiver: boolean;
    /** [lld] Keep the conditional mark of that same completion in this one context. */
    conditionalReceiver: boolean;
    constructor(first: StartId) {
        design();
    }
    include(this: mut<AlternativesAt>, code: Verified, actions: Actions, id: StartId): boolean {
        design();
    }
}

/** [lld] Index starts by linked point and exact context. Reject competing effects. */
export class Starts {
    /** [lld] Each checked wait has exactly one row at its finalizer's enter point. */
    readonly valid: boolean;

    /** [lld] At a finalizer entry use its protecting operation's verified continuation run, in order. */
    protect(point: Point): OperationId | null {
        design();
    }

    /** [lld] Index within that run by verified identity, including waits with equal observable contexts. */
    context(id: WaitingId): uint32 {
        design();
    }

    constructor(code: Verified) {
        design();
    }
    at(point: Point): borrow<List<AlternativesAt>, this> {
        design();
    }
    include(this: mut<Starts>, code: Verified, actions: Actions, at: Point, id: StartId): boolean {
        design();
    }
}

/** [lld] First named point, or the verified destination of the last invisible completion. */
export class Landing implements ImplicitlyCopyable {
    readonly route: RouteId;
    readonly point: Point | null;
    constructor(route: RouteId, point: Point | null) {
        design();
    }
}

/** [lld]
 * Enter a round after the initializer or step through the pre-test when
 * present, otherwise through the body. Specializing a constant condition
 * may leave no operation at its test. The child still owns entry.
 * Enter the first semantic phase of the occurrence, past any private
 * preparations that have no signal of their own.
 */
export function roundEntry(code: Verified, loop: Loop<Child>): Point {
    design();
}

/** [lld]
 * A Next enters its linked occurrence through the first evaluated child
 * of a proof-only scope. An empty branch-test or evaluation scope
 * enters its child even when the child needs no proof operation.
 * This includes predicates retained as evaluations by specialization.
 * When a normal yes or no enters an empty block and that block
 * returns to the same operation's completion at the same point, link
 * its Empty start to the incoming arm by block and arrival context.
 * Preserve its own changes, exits and cleanup before arrival. Only
 * the operation owns the common completion, independent of start order.
 * A separate lexical fallthrough keeps its own signal. Reject two
 * different empty continuations for the same incoming route.
 * A Next or First entering a private preparation follows the normal
 * completion of the loan or move in the arriving context. A cursor
 * projects its present item this way before Deliver for both a borrowed
 * and an owned value. Never restart the source acquisition. Require a unique
 * effect-free continuation. A preparation that cannot complete and has
 * no start belongs to the attempted operation in the same occurrence.
 * Enter its first following semantic phase, without inventing a completion.
 * A Completed arrives at that operation's
 * checked completion in the arriving context. Resume normal transfers
 * from a protected body, catch or finalizer at Protected.after. Follow a proof-only wrapper
 * only across normal, effect-free steps. Bound the structural search by
 * the complete operation count. At the end of a finalizer link
 * the verified resumption entry, including all of its effects, after that
 * body's completed cleanup. No other point owns it. Reject
 * missing, cyclic or ambiguous continuations before publishing any body.
 * Consecutive normal completions owned by the same point and context
 * form one departure only when the first explicitly continues into the
 * second. Keep both entries in order, including failure routes. A second
 * independent incoming signal remains a conflict.
 */
export class Landings {
    /** [lld] One ordered map of retained guard writes for path comparison and projection. */
    readonly flags: Flags;
    readonly conflict: Point | null;
    constructor(
        code: Verified,
        points: List<Point | null>,
        actions: Actions,
        failed: owned<Uint32Vector>,
        flags: owned<Flags>,
    ) {
        design();
    }
    /** [lld] One lookup for the failed end in cleanup projection and exit comparison. */
    failure(action: ActionId): StartId | null {
        design();
    }
    /** [lld] Compare the crossed scopes and complete cleanup continuations at two starts. */
    sameWork(code: Verified, left: StartId, right: StartId): boolean {
        design();
    }
    /** [lld] The exact hidden completion entered next, for chaining its scope entries. */
    next(route: RouteId): StartId | null {
        design();
    }
    /** [lld] An event that changes a live guard cannot vanish or be shared across different effects. */
    changes(id: StartId): boolean {
        design();
    }
    /** [lld] A continued entry is reached through its predecessor, never a second start on the public event. */
    continued(id: StartId): boolean {
        design();
    }
    at(route: RouteId): Landing {
        design();
    }
}

/** [lld]
 * Share an ordinary completed-only phase of an expression or statement
 * across waits when every checked row completes the same local transition.
 * Include operand evaluation and sequence fallthrough. A traversal instead
 * exhausts by leaving its loop. Follow all intervening continuations to
 * the same destination. Compare the work and failed successors by effect,
 * not entry identity. Each path must preserve its own incoming waiting
 * and closing state. Preserve distinct waits at the destination enter
 * of a finalizer and when the finalizer resumes them.
 * Refuse sharing if another signal or a replacement is present.
 */
export function commonLocal(
    code: Verified,
    landings: Landings,
    rows: List<AlternativesAt>,
    exhaustion: boolean,
): boolean {
    design();
}

/** [lld]
 * At the fallthrough of the finalizer itself, follow each possible normal
 * completion to the matching ResumeWaiting. Require at least one and no
 * retained work or changes before resumption. Keep the contextual paths.
 */
export function resumesWaiting(
    code: Verified,
    landings: Landings,
    actions: Actions,
    point: Point,
    rows: List<AlternativesAt>,
): boolean {
    design();
}

/** [lld] Test the recorded phase at the supplied occurrence. */
export function proofOnly(code: Verified, point: Point): boolean {
    design();
}

/** [lld] A finalizer's verified return to its pending transfer is entered by its completed body. */
export function resumption(code: Verified, id: StartId): boolean {
    design();
}

/** [lld]
 * A Leave replaces incoming waits only when the same explicit transfer
 * escapes in every case. Compare each new outer finalizer and its
 * resumption to the actual loop, return or error destination. A break
 * or continue inside the original protected extent preserves its wait.
 * Require identical payload, destination and entry effects. A throw escaping to the caller or closer delivers that same
 * error. A local catch or differing displaced cleanup retains its context.
 */
export function commonLeave(code: Verified, landings: Landings, rows: List<AlternativesAt>): boolean {
    design();
}

/** [lld]
 * A store or update can share one replacement if every path installs
 * the same write and preserves its incoming wait on successful completion.
 * Require equivalent displaced work, including failed ends. Keep the
 * installation owned by each original entry for its own continuations.
 */
export function commonReplacement(code: Verified, landings: Landings, rows: List<AlternativesAt>): boolean {
    design();
}

/** [lld]
 * Share a checked operation across pending transfers only with equal
 * local success and an equal escaping failure. Require the same operation
 * on both edges, including any operand cleanup. Omit success only when
 * the verified operation cannot complete in any context. Apply the proof equally
 * to invocations and implicit faults at expression and statement points.
 * Preserve the contexts of operands of explicit returns and throws.
 */
export function commonFailure(code: Verified, landings: Landings, rows: List<AlternativesAt>): boolean {
    design();
}

/** [lld] Return the unique completion matching both the operation and its waiting and closing context. */
export function completed(code: Verified, op: OperationId, at: Context): StartId | null {
    design();
}
