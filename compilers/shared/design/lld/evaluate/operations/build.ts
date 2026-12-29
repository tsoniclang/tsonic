/** [lld]
 * Owns: `Begin` to `Widen`
 */

import { design } from "../../design.js";
import { type Build, type Widen } from "../../core/operations/build.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type mut } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Account } from "../state/account.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";

export function outside(machine: Machine, source: Source, code: Verified, operation: Widen): TypeId | null {
    design();
}

export function build(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Build,
): void {
    design();
}
