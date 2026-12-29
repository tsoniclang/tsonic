/** [lld]
 * Owns: release steps, hooks and parts
 * Excludes: deciding what is released
 */

import { design } from "../../design.js";
import { type ActionId } from "../../core/bodies/release.js";
import { type mut } from "../../platform/core.js";
import type { Account } from "../state/account.js";
import { Captures, Discarding, Draining, Elements } from "../state/activity.js";
import type { Machine } from "../state/machine.js";
import { type Escaped, NeededInstance } from "../state/outcome.js";
import type { Source } from "../state/source.js";

export function discard(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    discarding: Discarding,
): NeededInstance | Escaped | null {
    design();
}

export function element(machine: mut<Machine>, account: mut<Account>, elements: Elements): void {
    design();
}

export function capture(machine: mut<Machine>, source: Source, account: mut<Account>, captures: Captures): void {
    design();
}

export function release(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    draining: Draining,
    id: ActionId,
): void {
    design();
}
