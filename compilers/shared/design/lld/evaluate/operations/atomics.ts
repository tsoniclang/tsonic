/** [lld]
 * Owns: Execute an admitted Word action and preserve the previous value
 * Excludes: choosing the order or width
 */

import { design } from "../../design.js";
import { type Atomic } from "../../core/operations/machine.js";
import { type mut } from "../../platform/core.js";
import type { Account } from "../state/account.js";
import { type Instruction } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { Prohibited } from "../state/outcome.js";
import type { Source } from "../state/source.js";

export function atomic(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    site: Instruction,
    operation: Atomic,
): Prohibited | null {
    design();
}
