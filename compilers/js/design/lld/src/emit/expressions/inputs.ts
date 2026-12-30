import { design } from "../../../design.js";
import type { Call } from "@core/bodies/expressions";
import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { borrow, uint32 } from "@platform/core";
import type { Source } from "../frame/source.js";

/** [lld] Inputs of a call by their formal position, and the copies that a reading formal makes unnecessary. */
/** [lld] The input at this position. The receiver, if there is one, has position zero. */
export function inputAt(node: Call<Use, Invocation>, index: uint32): borrow<Use, node> {
    design();
}

/** [lld] Whether the original can stand for the CopyValue input: a direct host instance with a reading formal, no end, a constant without an escaping loan or a private place of this body, no other input that changes or takes the root, and later inputs that cannot change it. */
export function original(source: Source, node: Call<Use, Invocation>, index: uint32): boolean {
    design();
}

/** [lld] The local or input at the root of a private place that is reached by fields and loans. */
function privateRoot(source: Source, use: Use): BindingRef | null {
    design();
}

/** [lld] Whether evaluation of the expression only reads and computes. Visit nested operands iteratively. */
function calm(source: Source, id: ExpressionRef): boolean {
    design();
}
