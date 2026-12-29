/** [lld]
 * Owns: Access to the element of an UnsafeCell, including transfer on opening
 * Excludes: proving exclusion
 */

import { design } from "../../design.js";
import { type InteriorMethod } from "../../core/operations/machine.js";
import { type mut } from "../../platform/core.js";
import type { Account } from "../state/account.js";
import { type Instruction } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import type { Escaped } from "../state/outcome.js";
import type { Source } from "../state/source.js";

export function interior(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    site: Instruction,
    action: InteriorMethod,
): Escaped | null {
    design();
}
