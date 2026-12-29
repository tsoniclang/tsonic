/** [lld]
 * Data and work: Mutable access to the last element
 * Excludes: owning the stack
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";

export function editLast<Value>(rows: mut<List<Value>>): mut<Value> {
    design();
}
