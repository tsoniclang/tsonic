/** [lld]
 * On IntegerOverflow stop required evaluation with Prohibited and the trail rooted at
 * the current operation. Preserve the caller's request site. A runtime parameter can
 * first acquire a known value here. Never send this result down a failure successor.
 * Owns: the loop, what an operation needs, the result
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { Account } from "../state/account.js";
import type { Machine } from "../state/machine.js";
import { type Outcome } from "../state/outcome.js";
import type { Source } from "../state/source.js";

export function run(machine: mut<Machine>, source: Source, account: mut<Account>): Outcome {
    design();
}
