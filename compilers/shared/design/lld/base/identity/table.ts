/** [lld]
 * Data and work: `Table<Key, Value>` appends dense facts and supports typed read, exchange and removal of an
 *   unpublished suffix
 * Excludes: allocating a key
 */

import { design } from "../../design.js";
import { type borrow, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import type { Id } from "./id.js";

export class Table<Key, Value> {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    append(this: mut<Table<Key, Value>>, value: owned<Value>): void {
        design();
    }

    pop(this: mut<Table<Key, Value>>): origins<Value, this> {
        design();
    }

    at(key: Id<Key>): borrow<Value, this> {
        design();
    }

    exchange(this: mut<Table<Key, Value>>, key: Id<Key>, value: owned<Value>): origins<Value, this> {
        design();
    }
}
