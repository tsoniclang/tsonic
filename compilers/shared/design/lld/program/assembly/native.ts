/** [lld]
 * Owns: The native statements of the source as contracts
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
