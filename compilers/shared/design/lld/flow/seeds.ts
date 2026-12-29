/** [lld]
 * Owns: The changes that a visit of a loop leaves for the next one
 * Excludes: The walk
 */

import { design } from "../design.js";
import type { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { type mut, type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import { type Facts } from "./facts.js";
import type { Merge, Paths } from "./paths.js";

export class Changes<K, V> {
    keys: IdList<K>;
    values: List<Id<V> | null>;

    readonly entry: uint32;

    constructor(entry: uint32) {
        design();
    }
}

export function changes<K, V>(head: Paths<K, V>, facts: Facts<K, V>): Changes<K, V> {
    design();
}

export function seed<K, V, R extends Merge<K, V>>(known: Changes<K, V>, facts: mut<Facts<K, V>>, rule: mut<R>): void {
    design();
}
