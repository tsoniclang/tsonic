import { move, type borrow, type mut, type origins, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Id } from "./id.js";

// Each analysis fills its own dense facts in the arena's insertion order.
export class Table<Key, Value> {
    private facts: List<Value>;

    constructor() { this.facts = createList<Value>(); }

    count(): uint32 { return rowCount(this.facts); }

    append(this: mut<Table<Key, Value>>, value: owned<Value>): void {
        appendRow(this.facts, move(value));
    }

    // Only the unpublished suffix of a speculative pass may be discarded.
    pop(this: mut<Table<Key, Value>>): origins<Value, this> {
        return popRow(this.facts);
    }

    at(key: Id<Key>): borrow<Value, this> {
        return rowAt(this.facts, key.position);
    }

    edit(this: mut<Table<Key, Value>>, key: Id<Key>): mut<Value, this> {
        return editRow(this.facts, key.position);
    }

    exchange(this: mut<Table<Key, Value>>, key: Id<Key>, value: owned<Value>): origins<Value, this> {
        return exchangeRow(this.facts, key.position, move(value));
    }
}
