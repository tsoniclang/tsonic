/** [lld]
 * Owns: blocks, scopes, loops, protected regions, and a departure on its way
 */

import { design } from "../../design.js";
import { Choose, Leave, Loop, Protect, Scope } from "../../core/operations/control.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type mut } from "../../platform/core.js";
import type { Fault } from "../../types/domains/operators.js";
import type { Account } from "../state/account.js";
import { Departure } from "../state/activity.js";
import type { Machine } from "../state/machine.js";
import { type Outcome } from "../state/outcome.js";
import type { Source } from "../state/source.js";

export function fail(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    operation: OperationId,
    fault: Fault,
): void {
    design();
}

export function control(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    id: OperationId,
    operation: Scope | Choose | Loop | Protect | Leave,
): void {
    design();
}

export function deliver(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    departure: Departure,
): Outcome | null {
    design();
}
