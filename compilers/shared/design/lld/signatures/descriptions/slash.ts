/** [lld]
 * Owns: whether a registered slash function has the shape that part 26 gives under "Package profile and slash
 *   literals", and the payload of its answer
 * Must not: run it
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

export function slashPayload(types: Types, result: TypeId): TypeId | null {
    design();
}

export function bindSlash(bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean {
    design();
}
