/** [lld]
 * Owns: the result of an evaluation as constants
 */

import { design } from "../../design.js";
import { type ConstantId } from "../../core/storage/constant.js";
import { type mut } from "../../platform/core.js";
import type { Account } from "../state/account.js";
import type { Memory } from "../state/memory.js";
import { type Produced, Prohibited, Refused } from "../state/outcome.js";
import type { ConstantRows } from "../state/source.js";

export function constantOf<R extends ConstantRows>(
    memory: Memory,
    rows: mut<R>,
    account: mut<Account>,
    result: Produced,
): ConstantId | Prohibited | Refused {
    design();
}
