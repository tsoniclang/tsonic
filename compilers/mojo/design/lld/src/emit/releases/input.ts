import type { RequirementId, Site } from "@program/targets/needs/need";
/** [lld]
 * Owns the spelling of approved static release operands, in signature order. A step consumes its receiver,
 * borrows an executor only for the operation that requires it and retains its own error type.
 * Emit each operation and any required error argument in the order given by the definition.
 * Use the occurrence's supply at a call and the specific requirement at a cleanup step.
 * Excludes: Release planning, a runtime function pointer or a new type for each step.
 */
import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { Id } from "@base/identity/id";
import type { InstanceId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";

/** [lld] Name the entry of a numbered step. */
export function stepRelease(number: uint32): string {
    design();
}

/** [lld] Bind all release inputs in the positions assigned by shared. */
export function bindStep(link: mut<Link>, id: InstanceId): void {
    design();
}

/** [lld] Use the formal step only for its own declared end and its corresponding application. */
export function stepCall(
    link: mut<Link>,
    requirement: RequirementId,
    type: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
): ExpressionId | null {
    design();
}

/** [lld] Append each supplied step using the exact call edge, including calls inside an arrow. */
export function passStep(
    link: mut<Link>,
    target: InstanceId,
    call: Site,
    args: mut<IdList<Type>>,
): void {
    design();
}
