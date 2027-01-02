import type { Id } from "@base/identity/id";
import type { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
/** [lld] Return a block for an invocation implemented by several statements. Keep already evaluated operands outside it. Include the entire growth loop so that a throwing clone takes the same failure transfer as a single call. Leave detached owner cleanup to the selected replacement. */
/** [lld]
 * Owns: The call itself: a function, a machine operation, a native function and a device operation.
 * Use the same direct closure identity for the capture operand and executor. A direct arrow whose declared target is a callable still receives its capture environment before the executor.
 * Excludes: The operands and the outcomes of the call.
 */

import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import type { Resize, ListAction, MachineTarget } from "@core/operations/machine";
import type { mut, ImplicitlyCopyable } from "@platform/core";
import type { SourceSite } from "@program/rows/program";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import type { Expression } from "../../tree/expression.js";

/** [lld] Both callee choice and receiver placement refer to the same static operation at the original expression. */
export function operationBinding(frame: Frame, call: Call<Use, Invocation>): Id<Binding> | null {
    design();
}

/** [lld] Address the supplied device number directly and pass context, receiver, selected arguments and diagnostic site once. */
export function deviceCall(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    prepared: PreparedCall,
): ExpressionId | null {
    design();
}

/** [lld] One evaluated invocation. Retain a native callee only for direct routines and callable values. Intrinsic, foreign, dispatch and device adapters own their invocation and take no synthetic callee. Retain the evaluated callee, original site and selected device diagnostic independently of child calls. */
export class PreparedCall implements ImplicitlyCopyable {
    readonly target: ExpressionId | null;
    readonly callee: ExpressionId | null;
    /** [lld] The callee is an arrow that is only called. `target` is then its native function and `callee` the struct with its captures, or null without captures. */
    readonly direct: boolean;
    readonly site: SourceSite;
    readonly diagnostic: string | null;
    constructor(
        target: ExpressionId | null,
        callee: ExpressionId | null,
        direct: boolean,
        site: SourceSite,
        diagnostic: string | null,
    ) {
        design();
    }
}

/** [lld] Keep Invocation.scopedWorker on the original external submission only. At Call.invoke enter the already bound routine with the prepared arguments, including any selected executor. Use failed for the native call and replacement for the separate content ends. Never substitute one for the other. Attach retention on success. Pass a selected Callable through its native call method. Never apply an object as a native function. A bound native member has already consumed the first evaluated operand in prepareCall, whether passed separately or in Call.inputs. Do not repeat that operand in the argument list. */
export function writeTarget(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    prepared: PreparedCall,
    values: IdList<Expression>,
): ExpressionId | null {
    design();
}

/** [lld] Read input and result types at the supplied expression identities. Use the selected method and Resize.clone. Publish a shortened length before its selected EndRange. Prepare the native detachment for clear or resize at the supplied invocation point. The projected EndRange owns ending its elements. Pop transfers its item to the result. It has no end at the call. */
export function machineList(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    row: ListAction,
): ExpressionId | Block | null {
    design();
}

/** [lld] Resolve the already selected Resize.clone through the same native placement as a direct call. An instance emitted on the receiver takes the fill as self. A free routine takes it after any executor input. Append only a successfully returned clone. A missing clone uses native duplication. */
function nextElement(frame: mut<Frame>, action: Resize, fill: ExpressionId): ExpressionId {
    design();
}

/** [lld] For ReplaceValue.view of Absence, execute exchangeplace once, consume the old empty shell and deliver None. Never project a payload from it. Dispatch the exact carrier, atomic, list, slice, scalar, error or replacement action. Preserve order and width after handoff. For storageEnd with a replacement, bind the native slot take and release to the same invocation. EndRange consumes one slot of carrier.element there. Do not release it in the call as well. */
export function machineCall(
    frame: mut<Frame>,
    node: Call<Use, Invocation>,
    values: IdList<Expression>,
    target: MachineTarget,
    site: SourceSite,
): ExpressionId | Block | null {
    design();
}
