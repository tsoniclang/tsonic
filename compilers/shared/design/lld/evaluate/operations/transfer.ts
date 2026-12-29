/** [lld]
 * Owns: `Move`, `Copy`, `Borrow`, `Write`, `replace value`
 * Excludes: releases
 */

import { design } from "../../design.js";
import { Held } from "../state/activity.js";
import type { Call } from "../../core/operations/call.js";
import { Borrow, Copy, Move, type Write } from "../../core/operations/transfer.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type mut } from "../../platform/core.js";
import type { Account } from "../state/account.js";
import type { Machine } from "../state/machine.js";
import { Prohibited } from "../state/outcome.js";
import type { Source } from "../state/source.js";

export function transfer(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Move | Copy | Borrow,
): Prohibited | null {
    design();
}

export function hold(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    write: Write,
): Held | null {
    design();
}

export function replace(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    call: Call,
): void {
    design();
}
