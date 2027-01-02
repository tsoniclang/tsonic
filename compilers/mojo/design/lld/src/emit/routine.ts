/** [lld] A generic routine whose failure follows its step uses the error parameter of the step as its own. */
/** [lld] Resolve the retained read of an owned result before emitting the body. The result binding is shared with the declaration and any choice or record which directly supplies it. */
/** [lld] An owned result carried unchanged from one owned input uses that input type, including each of its distinct origin parameters. */
/** [lld] An owned result storing a read uses the result binding, including inside an optional. A pointer supplies its pointee origin, a record lending a stored field supplies its own read parameter. Never substitute the lifetime of the handle. */
/** [lld] A mutable slice input takes its own inferred MutOrigin parameter unless the retained input already supplies its origin. Keep the element type unchanged. */
/** [lld] An owned record result can retain loans. Resolve a single direct supplier in its shared result binding against the native receiver or input. Preserve independent carried slots. */
/** [lld] Write the exact bound argument of a closed constructor input. Its inner loans are independent of the outer reference. */
/** [lld] Use the same order.writesThrough fact for a record in a routine as for an input lent again before its storage in a constructor. */
/** [lld] A writable record input without a retained origin requires mutable origins for its change positions, including nested ones. Retained inputs keep their exact relationship to the output. */
/** [lld] For a read optional bind its payload origin as an inferred input parameter. */
/** [lld] Keep immediate read view origin parameters inferred when receiving a whole view rather than the owner. */
/** [lld] Read the selected constructor result binding. Project retained union views and retained formal places onto the class origins and stored text views to StringSpan of that origin. */
/** [lld] Resolve the shared result binding against the receiver and declared source parameters after generated prefixes. Preserve carried origins independently of the containing input. */
/** [lld] Use the selected formal's text span form for synchronous inputs. Record its native form before creating the first reference. */
/** [lld] Use the pointer result type only for a proven whole read. Keep the declared parameter in a generic result. */
/** [lld] Select the whole union input by shared body and receiver-inclusive position. Mark the binding as a direct reference for all projections. */
/** [lld] Use the declared input and result for a generic host routine. Preserve the calling convention, including an origin for a returned pointer. */
/** [lld]
 * Owns: Mojo signatures and assembly of native routines from completed blocks.
 * A projected returned loan retains the positions of the supplied result path. Read the selected return places through frame/origins. A missing path or disagreement retains the whole source.
 * Excludes: Writing statements, closure bodies and binding layout.
 */

import type { Reading } from "./frame/source.js";
import { design } from "../../design.js";
import type { mut } from "@platform/core";
import type { SelectedBody, Signature } from "@program/targets/control/bodies";
import type { Block } from "../tree/block.js";
import type { Routine } from "../tree/routine.js";
import type { Run } from "../tree/run.js";
import type { Id } from "@base/identity/id";
import type { Type, Parameter } from "../tree/type.js";
import type { Frame } from "./frame/frame.js";
import type { Link } from "./frame/link.js";

/** [lld] A write through a record input requires mutable positions for the loans in
 * its actual arguments even if the enclosing record has no loan of its own.
 * Pass each fixed function input with the concrete type of its device binding. Keep it as a value or a read according to the parameter mode. Place the receiver, formal inputs, captures and selected implicit inputs in ABI order. A nonempty host Signature.captures owns one native environment pointer first, before an executor. Bind each capture with heldAs and exposed, the inverse of settleCaptures. Whole views stay whole. Bind a captured owner by the field itself. Frame.kept opens the cell on a read and empties it on a whole move when Storage.movesOutOfCapture is true. Use ref for a fixed address and mut for writable rights. Leave a scalar capture with an activation field addressed through that field. Only the maker can see the incoming environment parameter. Do not request an activation field just because the wrapper names an argument. A direct step access or a retained input home requests the field. This rule also covers a borrowed capture with a pointer representation. Its environment argument belongs to the maker. For a local owned parameter marked conditional by shared, keep the native input type and move it once from its own incoming name into the guarded home. Subsequent moves and ends use the same Keep. Fields remain the responsibility of the suspension frame. Expose a cell read pointer as its original place on function entry. The incoming parameter already carries the pointer. Project it exactly once. */
export function bindInputs(reading: Reading, frame: mut<Frame>): Run<Parameter> {
    design();
}

/** [lld] Use signature.result and fails, or the selected task result convention. Attach definition.site and the cost hint without changing identity. */
export function sourceRoutine(
    link: mut<Link>,
    body: SelectedBody,
    inputs: Run<Parameter>,
    code: Block,
    from: Id<Type> | null,
): Routine {
    design();
}

/** [lld] Whether a frame needs the address of its environment, because a capture has no field or a guarded one. */
export function readsCaptured(frame: Frame, signature: Signature): boolean {
    design();
}
