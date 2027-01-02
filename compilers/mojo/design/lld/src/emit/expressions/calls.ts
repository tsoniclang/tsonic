/** [lld]
 * Read WrittenDefinition.form for the NeedId and Site and supply for this call occurrence. A fixed body names its published
 * definition. A native bound uses the declared subject. A parameter uses its supplied position, including a selector.
 * Bind every requirement against this edge, even for two occurrences of the same call with equal actual arguments.
 * Retain the verified order of receiver, arguments, staging, transfers, suspension and cleanup. A static supply performs
 * no new evaluation of a source operand. A call in a retained but unreached branch has complete symbolic supplies.
 * A FromCaller names a parameter, a FromTerm supplies the concrete argument, and Built composes its ordered parts.
 * Never choose a callee by comparing actual types or counting uses.
 */
/** [lld] Read supplied arguments at the checked Call site before removing a method receiver from the native argument list. */
/** [lld] For a shared record input with mutable loan positions, evaluate the place once. Name an immutable reborrow at its first read in this suite and reuse it only for a stable shared binding. Keep type arguments and existing immutable positions. Preserve other inputs and calling conventions. */
/** [lld] An ordinary constructor keeps the generic arguments and infers the retained origins from the actual inputs. */
/** [lld] Read-only arm conversion accepts the span directly. Materialize an owned String only for the consumption of the text itself. */
/** [lld] At a direct text input use the same binding and receiver offset as the declaration. Forward a span unchanged through compatible inputs. Form a String only for a full text boundary. */
/** [lld] Specialize an independent method in the same owner-then-method order as its formals. Offset a method index by the original owner arity before looking up its projected position. */
/** [lld] Specialize the selected routine using precisely the parameter positions on its definition, including owner positions for a free method. Keep each open argument at its original index before projecting the list. */
/** [lld] When the selected stable copy of an arm has no wider backing, materialize it at the whole parameter conversion. An input already widened at its backing passes directly. */
/** [lld] Classify the direct parameter before evaluating a stable input. A read of a whole union uses its own representation even when a choice of other arms could have been borrowed from the source. */
import type { TypeId } from "@types/rows/type-rows";
/** [lld] Use the same direct host identity for selecting input and result carriers. */
/** [lld] Look up the direct host body and the same receiver-inclusive union input as the definition. Pass its whole source without constructing a read view. */
/** [lld] Supply the receiver’s closed parameters to a generic host method emitted as a free function. */
/** [lld] Supply the actuals of each selected generic callee using the call site in its original body. A constructor specializes the struct, not the constructor name. */
/** [lld]
 * Owns: The native call boundary after child evaluation.
 * Excludes: Choosing suppliers or repeating argument preparation.
 */

import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { ClosureId } from "@core/storage/key";
import type { uint32, mut } from "@platform/core";
import type { Expression as SelectedExpression } from "@program/targets/control/bodies";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import type { Expression } from "../../tree/expression.js";

/** [lld] Keep earlier arguments at the preparation boundary. When a sibling moved out of a record, name the pending field from its unpack and apply its selected input convention. */
export function beforeArguments(
    reading: Reading,
    frame: mut<Frame>,
    start: uint32,
    call: Call<Use, Invocation>,
    items: mut<IdList<Expression>>,
): void {
    design();
}

/** [lld] A later fallible actual with no saved home must finish while any preceding guarded owner still occupies its home. Name the fresh value before the invocation so that a failure cannot abandon an earlier owner on the Mojo evaluation stack. */
export function beforeHandoff(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    position: uint32,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Deliver an actual to the input of the selected signature, accounting for the receiver offset, callable and machine inputs. Adapt a loan before converting its type. A shared record view includes the change positions in its actual arguments, even if those are its only positions. */
export function argumentValue(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    position: uint32,
    given: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] The place of the captures of a direct arrow, for a call that lends them. A call that takes them over gets null: the operand of the callee adopts the arrow, and the caller writes the use. */
export function directCaptures(
    reading: Reading,
    frame: mut<Frame>,
    callee: Use,
    arrow: ClosureId,
): ExpressionId | null {
    design();
}

/** [lld] The type of the new object as the caller writes it, with the type variables of the caller. Null outside a generic body. */
export function declaredOwner(frame: Frame, call: Call<Use, Invocation>): TypeId | null {
    design();
}

/** [lld] Bind a direct native destination and prepare the observed arguments. Null delegates to the selected adapter without requesting a module function, a struct for an intrinsic operand or an unused receiver. Take Forward.number or Submissions.launches from expression.kernel. Perform all fallible adapter preparation while the caller still owns the values. */
export function prepareCall(
    callee: ExpressionId | null,
    frame: mut<Frame>,
    expression: SelectedExpression,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId | null {
    design();
}

/** [lld] Exercise the specified simultaneous or deferred rights at their cuts. Commit the prepared transfers at Call.handoff once. No conversion, launch selection or failing preparation remains. */
export function handoff(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    design();
}

/** [lld] At a host function or dispatch boundary deliver the typed pointer for a read of an inline cell. A projected read reuses its pointer. A separately declared native method receives self directly. Device, machine and library operations use their own conventions. */
export function callInput(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    input: Use,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] The fixed text that a device feature or a device failure names, or null for any other call. */
export function deviceText(reading: Reading, call: Call<Use, Invocation>): string | null {
    design();
}

/** [lld] Two elements of one list in one call. Mojo sees no difference between them, so all but the last are lent before the call without a tracked origin. Not in a kernel. */
export function separateElements(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    args: mut<IdList<Expression>>,
): void {
    design();
}

export function argumentDemand(reading: Reading, frame: Frame, call: Call<Use, Invocation>, position: uint32): uint32 {
    design();
}

/** [lld] Only an unsaved narrowing read going to a different view can share its conversion. Never substitute a whole owner at this boundary. */
export function readDestination(
    reading: Reading,
    frame: Frame,
    call: Call<Use, Invocation>,
    position: uint32,
): TypeId | null {
    design();
}
/** [lld] Preserve the inner loan and handoff, receive the outer read and repack it directly through its checked intermediate union. */
export function deliverRead(
    reading: Reading,
    frame: mut<Frame>,
    input: Use,
    to: TypeId,
    given: ExpressionId,
): ExpressionId {
    design();
}
