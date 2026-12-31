/** [lld]
 * Use one target for readiness and invocation. Resolve a paired external after reading a direct or indirect target.
 * Owns: targets, entering and leaving a frame
 */

import { design } from "../../design.js";
import { type Call } from "../../core/operations/call.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type mut } from "../../platform/core.js";
import type { Account } from "../state/account.js";
import { type Growth } from "../state/activity.js";
import type { Machine } from "../state/machine.js";
import { NeededInstance, Prohibited } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { type Cell, CellPlace } from "../state/value.js";

export function neededByCall(machine: Machine, source: Source, code: Verified, call: Call): NeededInstance | null {
    design();
}

export function request(machine: mut<Machine>, source: Source, account: mut<Account>): void {
    design();
}

export function hook(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    id: InstanceId,
    value: CellPlace,
): void {
    design();
}

export function grow(machine: mut<Machine>, source: Source, account: mut<Account>, growth: Growth): void {
    design();
}

export function call(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Call,
): Prohibited | null {
    design();
}

export function resultCell(machine: Machine, source: Source, slot: SlotId | null): Cell {
    design();
}

export function close(machine: mut<Machine>, account: mut<Account>): void {
    design();
}
