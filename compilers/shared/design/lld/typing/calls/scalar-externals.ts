/** [lld]
 * Owns: One careful contract from the native contracts of all winners
 * A requires fact is stated for the combined operation only if every winner states it.
 * Excludes: The contract of the winner that an instance calls
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type RulesId } from "../../source/external.js";
import type { DeclaredCall } from "./calls.js";

export function combined(headers: mut<Headers>, winners: List<DeclaredCall>, first: RulesId): RulesId | null {
    design();
}
