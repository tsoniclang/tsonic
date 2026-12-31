/** [lld]
 * Owns: the result of an evaluation as constants
 */

import { design } from "../../design.js";
import { type ConstantId } from "../../core/storage/constant.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Account } from "../state/account.js";
import type { Memory } from "../state/memory.js";
import { type Produced, Prohibited, Refused } from "../state/outcome.js";
import type { ConstantRows } from "../state/source.js";

/** [lld] The evaluated result contains a live Word or UnsafeCell. */
export class MutableStorage implements ImplicitlyCopyable {}

/** [lld]
 * Walk the stored fields, elements and selected arms. Reject interior
 * storage before looking up object fields. Neither an unused type argument
 * nor a local cell whose contents alone escape is part of the result.
 */
export function constantOf<R extends ConstantRows>(
    memory: Memory,
    rows: mut<R>,
    account: mut<Account>,
    result: Produced,
): ConstantId | MutableStorage | Prohibited | Refused {
    design();
}
