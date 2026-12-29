/** [lld]
 * Owns: Block identity, slot transitions, overlapping moves and the handoff to element release
 * Excludes: defining release order
 */

import { design } from "../../design.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { Call } from "../../core/operations/call.js";
import { type StorageMethod } from "../../core/operations/machine.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Account } from "../state/account.js";
import { type Instruction } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { type Memory } from "../state/memory.js";
import { Escaped } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { type ObjectId } from "../state/value.js";

export function violation(machine: mut<Machine>, source: Source, reason: string): Escaped {
    design();
}

export function carrierInput(machine: mut<Machine>, code: Verified, call: Call, position: uint32): ObjectId {
    design();
}

export function freeBlock(memory: mut<Memory>, account: mut<Account>, object: ObjectId): string | null {
    design();
}

export function storage(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    site: Instruction,
    action: StorageMethod,
): Escaped | null {
    design();
}
