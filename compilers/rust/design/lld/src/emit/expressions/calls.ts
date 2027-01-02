/** [lld]
 * Only a static contract admitting the driver takes a context argument.
 * Select that member's own component or project from the caller executor.
 * A method with a read-only type argument receives a reference at its
 * declared input position, independently of a provider's scalar ABI.
 * Use the declared parameter for a union injection. When the formal has
 * no union constructor, keep the actual type in the scope of the caller.
 * A fixed answer determines the routine. Obtain the storage of the actuals
 * from the corresponding call in its selected application, or a member where
 * this same site is reached. Require the same group. Use the declared
 * arguments to project the caller's binders, including nested constructors.
 * An ordinary call of a mixed routine supplies unit for every projected context. A call with a driver projects its borrows. A mixed caller forwards the exact requirement selected by shared at each call.
 * A routine with a separate fixed executor reason lends that executor even when one or more operation operands vary.
 * Read the parameter count only for a callable signature. A machine operation supplies its own storage and a declared member uses its contract.
 * Use the stored function pointer to decide reference passing for a callable input.
 * At handoff borrow the generic view of a newly owned argument once. Preserve an
 * existing reference to a view, including when the invocation has a closed signature.
 * Select the indirect call ABI from the stored callee image. When the written signature lends a parameter with an independent read view, borrow that view after evaluating the operand once.
 * A free operation uses its qualified trait path. All inputs retain their original order. Receiver syntax is reserved for receiver calls.
 * A declared copy is an explicit Copy, without a Call requirement. For a known class read cloneMethod from the published declaration and select its written body, including a total operator. Use this same group when preparing inputs and invoking the method. A bare parameter never names a class method. Only a structural copy can use native copy or clone directly.
 * Dispatch a lexical operation using the same name and input modes as the checked trait. A lexical selection does not imply an implicit receiver in the source signature.
 * Use the same compact-input decision on a declared member as on its
 * trait signature. The decision addresses the first ordinary argument at
 * zero even when the receiver has already been prepared.
 * Take a declared member contract by reference. Its fail and executor
 * requirements apply at handoff and invocation. A checked copy has a read
 * input and an owned result, with no callable signature to inspect.
 * Read WrittenDefinition.form for the NeedId and Site and supply for this call occurrence. A fixed body names its published
 * definition. A native bound uses the declared subject. A parameter uses its supplied position, including a selector.
 * Read a declared member at the invocation point of the enclosing definition and arrow path. Use its
 * declared failure and executor contract, also where a single selected implementation is infallible.
 * Bind every requirement against this edge, even for two occurrences of the same call with equal actual arguments.
 * Retain the verified order of receiver, arguments, staging, transfers, suspension and cleanup. A static supply performs
 * no new evaluation of a source operand. A call in a retained but unreached branch has complete symbolic supplies.
 * A FromCaller names a parameter, a FromTerm supplies the concrete argument, and Built composes its ordered parts.
 * Read both a requirement and a lexical overload as member invocations.
 * Their declared range controls argument modes, the executor and failure.
 * Use the published member name. Never treat them as direct functions.
 * Never choose a callee by comparing actual types or counting uses.
 */
/** [lld]
 * A direct read of a literal by a string formal uses the static str. Consult the selected native input for an external call. Preserve exact native owner references, otherwise pass a literal to a read of a string slice directly.
 * A known reference formal reborrows its input even for a lent result. Preserve the activation and staging decisions and explicit reborrows at unconstrained destinations.
 * Do not defer evaluation past a selected move or an earlier handoff of a value without native Copy. A failing later operand may need that owner on its cleanup edge.
 * A shared selected invocation on an exclusive function type goes through the read method. A choice requiring exclusive access can still have a shared arm.
 * Use the selected reference formal and proof of a local reference for an implicit reborrow.
 * For a static requirement use the member effect and the call effect of its final family. Retain selected paths and propagate a verified additional failure directly.
 * A statically dispatched call reads the member failure convention. Use qualified owner arguments whenever receiver notation is unavailable.
 * A direct mutable borrow marks the variable as written. This records access to the referent and is compatible with reborrowing it. Forbid taking the reference itself.
 * Complete the handoff after every formal has its final argument. Then add the caller when required.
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
 * Record concrete or open receiver arguments for qualified calls.
 * Apply the same whole-input convention as the callee. Pass the existing address, borrow the exact enum or form the selected nonescaping temporary. Keep all argument observations and activations at their original positions.
 * An owned save already determines its representation. Leave the choice owned and take the address at handoff.
 * Use the receiver-first formal type before observation, even when the source type is an individual arm. A read save at that conversion must hold the same form as the call.
 * Excludes: Choosing suppliers or repeating argument preparation.
 * Choose receiver syntax once, before owner arguments. Account for the exact self type and dropped borrow.
 * Use the prelude consuming traits and the release trait implemented by the owner. Keep joint arguments explicit.
 * For each direct routine call use the result convention of the written group and the failure route of this invocation.
 * Use the closed field storage choice. Only layout reads descriptor spelling. Reject an unknown choice before emission.
 * Call the selected generic external bridge with inference from its owner or constructor inputs. Keep the closed target when the native link differs.
 * An open actual passed to a chosen function dispatches through the bound on the first read. A closed actual keeps its direct call.
 * Select whole string inputs of foreign calls before forming a loan. Both argument preparation and the native adapter use the selected input shape.
 */

import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { ClosureId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Expression } from "../../tree/expression.js";

/** [lld] Exercise the specified simultaneous or deferred rights at their cuts. For a direct receiver-bound job keep its prepared operand.
 * For a selected worker pass its owned input through the ordinary callable conversion. Never lend the submitting executor to it. Apply ordinary parameter conversion to other inputs. Commit the prepared transfers at Call.handoff once. Only after that event may a direct unary call with an owned numeric result read a fresh unsuspended temporary directly. Keep the existing reference form through the place writer. A plain numeric input needs no address for either a shared read or a copy. Preserve any intervening work, conversion, mutable use, selected end or retained address. Use externalExecutor when entering a provider adapter. Use the invocation requirement for direct runtime operations and other targets. No conversion, launch selection or failing preparation remains. */
/** [lld] A declared copy uses the single checked operand and its copy
 * obligation. Copy the referent once, never a reference in its place.
 * A fallible copy must retain its own failure edge. */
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
