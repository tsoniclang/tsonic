/** [lld]
 * Resolve each body in the selected source scope. Require one ordinary function with a body.
 * Owns: The native statements of the source as contracts
 * A native binding supplies the identity and shape. Device facts accompany the
 * authored contract and undergo the same type and operation checks as on an
 * unbound declaration. Keep runtime roles and foreign links separate from binds.
 * Excludes: Reading a platform library
 * Check incoming positions for each concrete external declaration even
 * without a reached call. For dependent positions preserve the obligation
 * until application. Consult the same direction and contents rules as for
 * other external deliveries. An unsafe precondition cannot authorize
 * construction of a refined value from its base or from raw bytes.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Program } from "../rows/program.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Request } from "./requests.js";

export function checkSupplies(program: Program, bindings: Bindings, reports: mut<Reports>): boolean {
    design();
}

export function admitNative(bindings: mut<Bindings>, list: List<Request>, reports: mut<Reports>): boolean {
    design();
}
