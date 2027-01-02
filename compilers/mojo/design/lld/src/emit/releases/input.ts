/** [lld]
 * Owns: The compile-time input for a selected release and the corresponding arguments at calls.
 * The step consumes the declared value, borrows the executor if its release needs it and has the selected error. A family using both
 * signatures receives the error type first. A direct generic caller passes its own parameters
 * when the declared input matches. Otherwise select the exact release and its actual error. A native end supplies end[T=Value, E=Never] with the inferred type fully applied.
 * Excludes: Release planning, a runtime function pointer or a new type for each step.
 */
import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";

/** [lld] Name the entry of a numbered step. */
export function stepRelease(number: uint32): string {
    design();
}

/** [lld] Bind the function parameter after the type arguments and before loan origins. */
export function bindStep(link: mut<Link>, id: InstanceId): void {
    design();
}

/** [lld] Use the formal step only for its own declared end and its corresponding application. */
export function stepCall(
    link: mut<Link>,
    source: TypeId | null,
    type: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
): ExpressionId | null {
    design();
}

/** [lld] Forward the same step across the call or supply its implementation at the boundary. */
export function passStep(
    link: mut<Link>,
    target: InstanceId,
    source: InstanceKey | null,
    args: mut<IdList<Type>>,
): void {
    design();
}
