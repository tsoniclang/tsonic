import { unchanged } from "./deltas.js";
import type { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt } from "../platform/list.js";
import { type Facts, sameFact } from "./facts.js";
import type { Merge, Paths } from "./paths.js";

// What a visit of a loop has learned: the keys that had another value at the start of the last round than at the entry.
export class Changes<K, V> {
    keys: IdList<K>;
    values: List<Id<V> | null>;

    readonly entry: uint32;

    constructor(entry: uint32) {
        this.entry = entry;
        this.keys = new IdList<K>();
        this.values = createList<Id<V> | null>();
    }
}

// `facts` are those of the entry again.
export function changes<K, V>(head: Paths<K, V>, facts: Facts<K, V>): Changes<K, V> {
    let result = new Changes<K, V>(facts.logged());
    for (let position: uint32 = 0; position < head.count(); position += 1) {
        const key = head.key(position);
        const value = head.value(position);
        if (sameFact<V>(facts.get(key), value)) {
            continue;
        }
        result.keys.append(key);
        appendRow(result.values, value);
    }
    return move(result);
}

// The next visit starts with its own entry and with these changes. A walk from the entry alone ends with the same facts.
export function seed<K, V, R extends Merge<K, V>>(known: Changes<K, V>, facts: mut<Facts<K, V>>, rule: mut<R>): void {
    // The caller already limits reuse to the same pass and transfer rules.
    // An unchanged output key can still depend on a changed input elsewhere.
    if (known.keys.count() === 0 || !unchanged<K, V>(facts, known.entry, null)) {
        return;
    }
    for (let position: uint32 = 0; position < known.keys.count(); position += 1) {
        const key = known.keys.at(position);
        const entry = facts.get(key);
        const joined = rule.merge(key, entry, rowAt(known.values, position));
        facts.set(key, joined);
    }
}
