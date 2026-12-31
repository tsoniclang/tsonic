/** [lld]
 * Resolve each body in the selected source scope. Require one ordinary function with a body.
 * Owns: The native statements of the source as contracts
 * A native binding supplies the identity and shape. Device facts accompany the
 * authored contract and undergo the same type and operation checks as on an
 * unbound declaration. Keep runtime roles and foreign links separate from binds.
 * Excludes: Reading a platform library
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Request } from "./requests.js";

export function admitNative(bindings: mut<Bindings>, list: List<Request>, reports: mut<Reports>): boolean {
    design();
}
