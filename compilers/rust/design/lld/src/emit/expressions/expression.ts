/** [lld]
 * A fixed background task launches once. A declared choice consumes the result in its own handoff cleanup and has no subsequent launch.
 * Use the same generic arguments for a direct closure item and a stored function value.
 * For a loan crossing a projection, use the tree operation that returns its referent without copying.
 * Refer to the conditional field capability of the selected structural question. Both tests and reads use its checked positive arms.
 * Evaluate a negated input once before applying logical negation.
 * A generic comparison observes both operands by place in source order. Borrow the associated
 * read form of stored owners. A read of the same scalar through its base projection keeps
 * the referent through lexical dispatch. Preserve every selected save and conversion.
 * Resolve a projected field from the corresponding stored expression.
 * This includes nested reads. A narrowed arm retains its type and a field loan its mode.
 * Visit each scalar operand once, left then right, before forming its result or taking its failure edge.
 * A symbolic operand has its own installation point. Lower it exactly once
 * with the other constant operands before advancing past that point.
 * A written calculation observes the left operand and then, when present,
 * the right operand once. Obtain both Rust types from the enclosing head.
 * Use the rule giving the declaration predicate. Carry a possible failure
 * through the selected compute event, retaining its checked cleanup path.
 * Pass the original encoded literal to its declared domain before installation.
 * A plain scalar field can use the adjacent owned call that produced its base. Preserve storage when the field lends or the base has a separate end.
 * Use the field spelling of the selected capture for each initializer.
 * Project through a small value parameter directly when it already denotes the local value.
 * Compare string literals without constructing an owner for either read. Keep the original order and saves.
 * Owns: Typed expression recursion and the consumption of each operand at its use.
 * Project a separated field from its slot and take the slot only on a selected move.
 * Record a reference returned by a field projection or call at its production.
 * Coalescing to a read of a payload converts an owned optional into its read view before the match.
 * Mark a saved fallback owner before entering its arm. Preserve acquire and installation events.
 * At a selected payload projection, first check for the binding of the proven edge.
 * Use the input expression as the name origin for each held operand of a deferred call.
 * Delegate a non-changing immediate element use to the native read operation. Keep place selection separate from handoff for writes and delayed activations.
 * Pass an existing shared reference directly when an earlier deferred argument needs no additional save of it.
 * Scope the conditional proof to its two operands. Carry a final read into the base of a field and restore the outer access before any other child.
 * Limit a short-circuit decision to its own alternatives so a proof on the right cannot escape the join.
 * Pass a whole input requirement to each selected choice edge before observing that edge. Reach its installation after forming the requested address.
 * Excludes: Inferring effect order, rights or backing. A function value never enters the referenced body.
 * Honor Use.save and plan any further Rust input home before writing its hold.
 * Check address ownership, code before a later argument, and deferred or simultaneous loans.
 * A read after a saved move must be a direct Rust place to stay inline. A computed place can still fail
 * while the earlier saved owner belongs to its exit.
 * A dense sequence with no separate saves or releases evaluates its elements in their own operand blocks.
 */

import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type {
    Read,
    Projection,
    Compare,
    Prefix,
    Conditional,
    ShortCircuit,
    Coalesce,
    Construct,
    Interpolate,
    FunctionValue,
    Call,
    Wait,
} from "@core/bodies/expressions";
import type { Arm } from "@core/bodies/statements";
import { Point } from "@core/bodies/structure";
import type { ExpressionRef } from "@core/bodies/structure";
import type { mut, uint32 } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Expression } from "../../tree/expression.js";

/** [lld] A required operand must produce a Rust expression, including unit. */
export function operand(frame: mut<Frame>, page: Source, use: Use): ExpressionId {
    design();
}

/** [lld] Visit this child at its source position. Apply observe, save, selectors, support, activation, decision and handoff as given. The consumer completes its own installation point once. A void or stopped child has no native value. */
export function writeUse(frame: mut<Frame>, page: Source, use: Use, owner: Point | null): ExpressionId | null {
    design();
}

/** [lld] Use Rust comparison borrowing for a plain unsaved copy. A required saved observation still holds a separate value. */
function comparisonOperand(frame: mut<Frame>, page: Source, use: Use): ExpressionId {
    design();
}

/** [lld] Read body.expression(use.expression) and dispatch its selected kind, carrying the exact type, site and events. For a discarded call observed at invocation, retain a saved result for selected cleanup. With no Rust end, emit the checked call directly before proceeding to the completed and handoff edges. Evaluate successive keys with lazy disjunction, preserving each key’s preparation only on its incoming path. Never visit another operand to predict placement. */
export function writeExpression(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    design();
}

/** [lld] Emit the selected form. Each operation records only its own signals at commitment. Use the selected constant and record its installation. Read a type test operand once before testing the closed alternative. Supply the closed array type to zero fill without evaluating any operand. */
function dispatch(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    design();
}

/** [lld] Name the selected binding or module constant and consume its exact acquire point if present. The incoming use supplies the access and time of the read. */
function writeRead(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Read): ExpressionId | null {
    design();
}

/** [lld] Visit the base before its chosen field, shared member, arm, through-loan or checked selector. Complete acquire after selection and do not repeat an effectful index. */
function writeProjection(frame: mut<Frame>, page: Source, use: Use, node: Projection<Use>): ExpressionId | null {
    design();
}

/** [lld] Preserve the relation and subject domain, including signedness, text and identity. */
function writeCompare(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    design();
}

/** [lld] Emit each required effect in order inside this operand before visiting result. A failed effect skips the remaining children. */
function writePrefix(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Prefix<Use>): ExpressionId | null {
    design();
}

/** [lld] Evaluate the first key or nest the next in its miss. Complete nested keys before the supplied joint decision. */
export function writeKeys(frame: mut<Frame>, page: Source, item: Arm<Use>, index: uint32): ExpressionId {
    design();
}

/** [lld] Write the selected operand and installation in the same Rust block. */
function arm(frame: mut<Frame>, page: Source, use: Use, install: Point | null, result: ExpressionRef): ExpressionId {
    design();
}

/** [lld] Emit only the selected child on each edge, including its supplied conversion. Join the native value once. */
function writeConditional(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Return the decisive left answer directly. Evaluate the right use and its ends only on the other edge. */
function writeShortCircuit(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Preserve a known present payload. Use the stored result form for both arms of a retained optional. Take a conditional saved owner once. Observe the left once, apply acquire on presence before delivery and evaluate the fallback only on absence. */
function writeCoalesce(frame: mut<Frame>, page: Source, consumer: Use, node: Coalesce<Use>): ExpressionId | null {
    design();
}

/** [lld] Record demand for the fieldwise constructor on this visit. Emit parts in order and seal the receiver only at complete. */
function writeConstruct(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Construct<Use>): ExpressionId | null {
    design();
}

/** [lld] Evaluate parts in order. Use the selected scalar formatting and append to an independent native String. */
function writeInterpolate(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Interpolate<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Capture in use order. Use the selected environment, moving owned captures and borrowing only for the supported interval. Reference its separately selected routine. A one-shot supplier moves its capture record into a native closure at the original evaluation and does not construct a stored callable. */
function writeFunctionValue(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: FunctionValue<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Evaluate callee, receiver and inputs in that order. Check each child departure, then prepareCall with the containing Expression. Only success reaches handoff and then invoke, each once. If the call itself is the observation of a saved result, store the result before completing it and return no later operand. */
function writeCall(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    node: Call<Use, Invocation>,
    future: boolean,
): ExpressionId | null {
    design();
}

/** [lld] Produce a native future at a direct consuming wait, including observation and handoff. Return null without emitting anything for a task handle. */
export function directFuture(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    design();
}

/** [lld] Take the task once and use the indicated ready or pending edge. Resume at delivery without repeating any prefix. */
function writeWait(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Wait<Use, Suspension>,
): ExpressionId | null {
    design();
}

/** [lld] Bind the native destination and prepare arguments through each named deferred child before borrowing its place. Use inputHome only when an argument must wait. An unsaved clone before another argument must run before that argument can take its source. A final independent clone can stay in the call. Keep a plain unsaved value in the call if earlier deferred borrows cannot conflict with it and evaluating it in place adds no work. Preserve the immediate reborrow of a changing parameter even when no hold is required. Never displace a selected save.
 * Keep the supplied callable in its source representation through this step. The Rust provider has already excluded kernel demand. Perform all fallible adapter preparation while the caller still owns the values. */
export function prepareCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId {
    design();
}

/** [lld] Start a direct producer once unless the surrounding Wait consumes the future. Retain the resulting task only if selected. Preserve a synchronous producer’s Result for its owning failure interval. Retention itself returns a task, including on admission refusal. */
export function rawCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    future: boolean,
): ExpressionId | null {
    design();
}
