/** [lld]
 * A known reference formal reborrows its input even for a lent result. Preserve the activation and staging decisions and explicit reborrows at unconstrained destinations.
 * Do not defer evaluation past a selected move or an earlier handoff of a value without native Copy. A failing later operand may need that owner on its cleanup edge.
 * A shared selected invocation on an exclusive function type goes through the read method. A choice requiring exclusive access can still have a shared arm.
 * Use the selected reference formal and proof of a local reference for an implicit reborrow. A single adjacent saved optional can lend its payload directly for a call with no result loan or cleanup. Keep branch and activation boundaries.
 * A conditional home with no end or surviving loan may transfer an adjacent call. Retain any home that lends into the enclosing choice.
 * For an owned, non-lending result, inline a single adjacent evaluated call at its first use, including a shared receiver. Visit inputs from the last to the first so a saved earlier argument cannot cross a later effect. Stop at an earlier activation or an observable release.
 * For a static requirement use the member effect and the call effect of its final family. Retain selected paths and propagate a verified additional failure directly.
 * A statically dispatched call reads the member failure convention. Use qualified owner arguments whenever receiver notation is unavailable.
 * Consult the final family storage proof when eliminating a saved operand. A stored loan in any application rules out the substitution.
 * A direct mutable borrow marks the variable as written. This records access to the referent and is compatible with reborrowing it. Forbid taking the reference itself.
 * Complete the handoff after every formal has its final argument. Only then consider adjacent inputs and add the caller executor.
 * At handoff a direct reference formal may reborrow an unchanged local. Preserve the explicit operation on a changing input for a saved, deferred, joint, converted or lending use. Never infer a coercion site from a concrete instantiation of a by-value formal.
 * A witnessed call on an abstract receiver uses its trait method with the same argument evaluation, effects and borrowing already selected for the concrete call.
 * Resolve the formal representation after delivery. In particular use the saved value as the source of an owned read, and the selected place as the source of a reference.
 * A direct shared read of the same type can hand off the existing reference underlying a safe load. Require an immediate read and a shared address. Retain all conversions and deferred reborrows.
 * For an open read input use its reference directly or take the address of the completed operand. Keep prior evaluation and staging unchanged.
 * Deliver a small value at the selected handoff by reading its evaluated address once, after required saves.
 * Owns: The native call boundary after child evaluation.
 * At handoff use saved operand types before taking addresses. Keep deferred selections at their activation.
 * The call takes an unsaved direct local or direct field without a hold when its native base is independent of preceding deferred places. Preserve the base through checks, owner separations and retained borrows.
 * A hold before activation keeps a stable read of an owned union by reference, including its last use.
 * Pass the actual arguments of each call to a shared routine. A shared caller uses the original argument origins.
 * A final stable place may pass directly. Restrict field disjointness to different direct fields reached from the same base.
 * Supply the installed arguments for inference and mark calls returning unit from their selected signature.
 * For a final implicit copy, test the original place for disjointness and retain the clone at the call.
 * Resolve the current body by its instance or closure key before comparing frame circles.
 * At the call, consume an adjacent single-use alias of a plain local or shared address directly. Require the staging slot of this very argument. Respect the same separation from earlier deferred inputs and keep changes, snapshots, and loans requiring a home.
 * Record concrete or open receiver arguments for qualified calls.
 * Apply the same whole-input convention as the callee. Pass the existing address, borrow the exact enum or form the selected nonescaping temporary. Keep all argument observations and activations at their original positions.
 * An owned save already determines its representation. Leave the choice owned and take the address at handoff.
 * Use the receiver-first formal type before observation, even when the source type is an individual arm. A read save at that conversion must hold the same form as the call.
 * Excludes: Choosing suppliers or repeating argument preparation.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { ClosureId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Binding } from "../../tree/binding.js";
import type { Expression, Global } from "../../tree/expression.js";

/** [lld] Exercise the specified simultaneous or deferred rights at their cuts. For a direct receiver-bound job keep its prepared operand.
 * For a selected worker pass its owned input through the ordinary callable conversion. Never lend the submitting executor to it. Apply ordinary parameter conversion to other inputs. Commit the prepared transfers at Call.handoff once. Only after that event may a direct unary call with an owned numeric result read a fresh unsuspended temporary directly. Keep the existing reference form through the place writer. A plain numeric input needs no address for either a shared read or a copy. Preserve any intervening work, conversion, mutable use, selected end or retained address. Use externalExecutor when entering a provider adapter. Use the invocation requirement for direct runtime operations and other targets. No conversion, launch selection or failing preparation remains. */
export function handoff(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    design();
}

/** [lld] At Call.invoke enter the already bound routine with the prepared arguments, including any selected executor. Use the declaration ABI for direct, uniform and requirement calls. Leave the selected failure edge and task admission to rawCall. When an input consumes a guarded outer loan holder, keep the invocation result and clear the now empty input slot before routing either outcome. */
export function invoke(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    target: ExpressionId,
    values: IdList<Expression>,
): ExpressionId | null {
    design();
}

/** [lld] Look up only a concrete capture record registered by its declaration. A known supplier behind a uniform value still uses the uniform ABI. */
function directClosure(frame: Frame, page: Source, call: Call<Use, Invocation>): ClosureId | null {
    design();
}

/** [lld] Return the selected body number only when the called Rust item itself produces a future. Use it for executor ownership and payload release. */
export function taskBody(frame: Frame, page: Source, call: Call<Use, Invocation>): uint32 | null {
    design();
}

/** [lld] Identify a native local or an immutable non-lazy static behind an ordinary field path and safe references. Exclude storage with its own access protocol and expressions that perform work. A deferred changing place may carry a write mark on its root. A read may not. No spelling comparison. */
function directBase(frame: Frame, value: ExpressionId, changing: boolean): Id<Binding> | Global | null {
    design();
}

/** [lld] Leave an unsaved read, copy or immediate reborrow in the call only when no preceding deferred operand needs the same native base. A MoveValue sent to a read input is eligible only as an address already formed with Use.sourceUnchanged. Keep the same independent base test. Require a selected place for a changing reborrow. A non-lazy static is always separate from a changing place. Retain computed inputs and selected conversions, separations and loan backing at their preparation point. */
export function directInput(
    frame: Frame,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    use: Use,
    value: ExpressionId,
): boolean {
    design();
}

/** [lld] Reborrow an incoming changing reference even when the call takes it directly. Hold the address of a stable union place until invocation, including a transferable last read. The view of its arm follows at the handoff. */
export function heldInput(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Whether the use is a changing loan of an element at a constant position. Its selection has no effect, so the call itself can form it. */
export function constantElement(page: Source, use: Use): boolean {
    design();
}

/** [lld] Whether the frame of the callee would contain the frame of this body again. */
export function ownCircle(page: Source, callee: uint32): boolean {
    design();
}

/** [lld] `Box::pin` of a future. */
export function pinned(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Select the formal before observing any choice or read save. Keep a complete union at the read, including a receiver. */
export function prepareInput(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    position: uint32,
    use: Use,
): void {
    design();
}

/** [lld] Eliminate a single adjacent home for a nonescaping operand with the same native representation. A call, address or copy retains its original effects. */
export function adjacentInput(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    design();
}
