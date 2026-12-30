/** [lld]
 * Owns: The native call boundary after child evaluation.
 * Excludes: Choosing suppliers or repeating argument preparation.
 */

import { design } from "../../../design.js";
import { type ImplicitlyCopyable, type uint32, type mut, is } from "@platform/core";
import type { SourceSite } from "@program/rows/program";
import { type ExpressionId, member } from "../frame/expression.js";
import type { Reading } from "../frame/source.js";
import {
    type Expression as SelectedExpression,
    type Invocation,
    type Submissions,
    Device,
    Callable,
    Forward,
} from "@program/targets/control/bodies";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { ClosureId } from "@core/storage/key";
import type { Frame } from "../frame/frame.js";
import { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { CallSignature } from "@core/storage/signature";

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

/** [lld] The type and the access that a call wants for one input. */
export class Formal implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly owned: boolean;
    readonly lent: boolean;
    constructor(type: TypeId, access: PassingMode) {
        design();
    }
}

/** [lld] The input at `position` of `Call.inputs`. A CallSignature has its inputs in the program, after the receiver if it is a separate operand. A called value has them in its function type. Null for a machine operation, whose signature is only its result type. */
export function formalInput(reading: Reading, call: Call<Use, Invocation>, position: uint32): Formal | null {
    design();
}

/** [lld] The arrow behind a callee whose every use is a direct call, by `Frame.arrow`. Null for every other callee. */
export function directCallee(reading: Reading, frame: Frame, call: Call<Use, Invocation>): ClosureId | null {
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

/** [lld] At Call.invoke enter the already bound routine with the prepared arguments, including any selected executor. Use failed for the native call and replacement for the separate content ends. Never substitute one for the other. Attach retention on success. Pass a selected Callable through its native call method. Never apply an object as a native function. A bound native member has already consumed the first evaluated operand in prepareCall, whether passed separately or in Call.inputs. Do not repeat that operand in the argument list. */
export function invoke(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    prepared: PreparedCall,
    values: IdList<Expression>,
): ExpressionId | null {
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
