/** [lld] A routine supplies the static operations that its callee uses or forwards, in the callee's declaration order. Pass the enclosing operation on an open edge. At a closed boundary supply the selected module function with its real origins or the existing member qualified by its receiver. Preserve the exact failure type. Never wrap a witness or erase an origin. */
/** [lld] Pass the release function and its error type where the selected generic routine requires them. */
/** [lld] Only an applied method owner supplies a list of class arguments. An ordinary method on a non-application keeps its plain member. */
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { ExpressionId } from "../frame/expression.js";
/** [lld] One function that chooses between the closed bodies of a routine by the type, at compile time. */
import { design } from "../../../design.js";
import { type Layout } from "../../layout/layout.js";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type mut } from "@platform/core";
import type { Link } from "../frame/link.js";

/** [lld] def hash[K: Movable, …](key: ReadOf[K, …]) -> UInt32: comptime if K == String: return hash_string(rebind[StringSpan[…]](key)) A body with parameters calls it where each type has a body of its own. */
export function writeChooser(link: mut<Link>, layout: Layout, first: InstanceId): void {
    design();
}

/** [lld] Append exactly the operations used or forwarded here to the routine's compile-time parameters. Keep the receiver in the signature. */
export function bindOperations(link: mut<Link>, layout: Layout, id: InstanceId): void {
    design();
}

/** [lld] Use the declared arguments of the caller. A direct ReadOf of an origin-bearing argument gets its type from the operand before lending. */
export function calledRoutine(
    link: mut<Link>,
    target: InstanceId,
    source: InstanceKey | null,
    values: IdList<Expression> | null,
): ExpressionId {
    design();
}

/** [lld] Select each independent method parameter from the owner as written by the caller, keeping its saved place through a read carrier. Other methods take no such parameters. */
export function calledMethod(
    link: mut<Link>,
    target: InstanceId,
    name: string,
    source: InstanceKey | null,
    values: IdList<Expression>,
): ExpressionId {
    design();
}
