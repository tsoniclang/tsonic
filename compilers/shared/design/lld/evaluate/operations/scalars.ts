/** [lld]
 * Owns: the code units of a text, a character or a code from its number, and joining the parts of a text
 * Excludes: how a number is written
 */

import { design } from "../../design.js";
import { type ScalarUnitKind } from "../../core/operations/machine.js";
import type { Join } from "../../core/operations/build.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type mut } from "../../platform/core.js";
import { type Fault } from "../../types/domains/operators.js";
import { Scalar } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { type Instruction } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";

export function scalarUnit(
    machine: mut<Machine>,
    source: Source,
    site: Instruction,
    action: ScalarUnitKind,
): Fault | null {
    design();
}
export function scalarText(value: Scalar): string {
    design();
}

export function join(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Join,
): null {
    design();
}
