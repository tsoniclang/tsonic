import { design } from "../../../design.js";
import type { Call } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { borrow, uint32 } from "@platform/core";
import type { Source } from "../frame/source.js";

/** [lld] Inputs of a call by their formal position, and the copies that a reading formal makes unnecessary. */
/** [lld] The input at this position. The receiver, if there is one, has position zero. */
export function inputAt(node: Call<Use, Invocation>, index: uint32): borrow<Use, node> {
    design();
}

/** [lld] Use a direct host instance's readOnlyInput together with the selected sourceUnchanged on a CopyValue with no end. */
export function original(source: Source, node: Call<Use, Invocation>, index: uint32): boolean {
    design();
}

/** [lld] Whether a Lend input can go to the call without a home of its own: the result is owned and its type contains no loan, so nothing reaches the value after the call. */
export function passing(source: Source, node: Call<Use, Invocation>, index: uint32): boolean {
    design();
}
