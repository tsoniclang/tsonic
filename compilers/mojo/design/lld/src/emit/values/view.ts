/** [lld]
 * Owns: Typed receiver representation and requirement calls.
 * Excludes: Rebuilding supplier sets from interface uses.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Invocation, DispatchSlot } from "@program/targets/control/bodies";
import type { DeliveryId } from "@core/storage/key";

/** [lld] Project the declared receiver once, preserving its actual owner and access. Use the same Callables.receivers decision as dispatchFields. Closed read layouts use readView with the actual span or stable receiver place. Preserve the storage check for a pointer. Only erased receivers carry an object and numeric code. The borrowed objectof preserves the receiver’s origin until its address enters the selected dispatch carrier. It erases the pointee type only. An owned class moves into an object of the heap. A read one stays where it is, and the view holds its address. */
export function view(frame: mut<Frame>, delivery: DeliveryId, value: ExpressionId, owned: boolean): ExpressionId {
    design();
}

/** [lld] Evaluate the source descriptor once. For each typed read arm reproject the original subject under its unchanged delivery number into the receiving layout. Otherwise transfer the existing code and any object and count into descriptor. Conversion neither allocates nor ends the payload. */
export function convertView(frame: mut<Frame>, source: TypeId, target: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Use the selected requirement and closed supplier choices for native dispatch. */
export function viewCall(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    target: DispatchSlot,
): ExpressionId | null {
    design();
}
