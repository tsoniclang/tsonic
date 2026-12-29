/** [lld]
 * Owns: running the two operations, `Split` and advancing an iteration
 */

import { design } from "../../design.js";
import { Advance } from "../../core/operations/control.js";
import { type Parts } from "../../core/operations/parts.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type mut } from "../../platform/core.js";
import { type Fault } from "../../types/domains/operators.js";
import type { Account } from "../state/account.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";

export function divide(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Parts,
): Fault | null {
    design();
}

export function advance(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    request: Advance,
): boolean {
    design();
}
