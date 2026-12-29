/** [lld] Publish the selected callback sets without exposing the private supply graph. */
import { design } from "../../../design.js";
import type { Point } from "../../../core/bodies/structure.js";
import type { List } from "../../../platform/list.js";
import type { Suppliers } from "../selection/suppliers.js";
import type { CallbackSupplier } from "./bodies.js";
import type { Observations } from "./observations.js";

/** [lld]
 * At a call's proof invoke point project one set per formal input, excluding
 * its separate receiver. Preserve unresolved inputs as null. Proved absence
 * is an empty set. Translate each known invocation into this domain, keeping
 * the executor requirements of invocation and environment release distinct.
 */
export function callbacks(
    view: Observations,
    suppliers: Suppliers,
    invoke: Point,
): List<List<CallbackSupplier> | null> {
    design();
}
