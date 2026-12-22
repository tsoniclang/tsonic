import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt } from "../platform/list.js";
import { type Facts, sameFact } from "./facts.js";

export interface Merge<K, V> {
    merge(this: mut<this>, key: Id<K>, left: Id<V> | null, right: Id<V> | null): Id<V> | null;
}

// One destination, such as the step of a loop. Each predecessor starts from the same mark.
// Only changes since that mark are retained, even for a branch inside a long block.
export class Paths<K, V> {
    readonly mark: uint32;
    private reached: boolean;
    private keys: PairIndex;
    private values: List<Id<V> | null>;

    constructor(mark: uint32) {
        this.mark = mark;
        this.reached = false;
        this.keys = new PairIndex();
        this.values = createList<Id<V> | null>();
    }

    reachable(): boolean { return this.reached; }

    // The keys that some path has changed, and their joined values.
    count(): uint32 { return this.keys.count(); }
    key(position: uint32): Id<K> { return new Id<K>(this.keys.leftAt(position)); }
    value(position: uint32): Id<V> | null { return rowAt(this.values, position); }

    // The work of one more path.
    cost(facts: Facts<K, V>): uint32 { return this.keys.count() + (facts.mark() - this.mark); }

    // Collect only continuing predecessors. For a loop header, a changed answer requests another round.
    collect<R extends Merge<K, V>>(this: mut<Paths<K, V>>, facts: Facts<K, V>, rule: mut<R>): boolean {
        const end = facts.mark();
        if (end < this.mark) throw new Error("Path starts before its fork");
        let changed = !this.reached;
        for (let slot: uint32 = 0; slot < this.keys.count(); slot += 1) {
            const key = new Id<K>(this.keys.leftAt(slot));
            const left: Id<V> | null = rowAt(this.values, slot);
            const right = facts.get(key);
            if (sameFact<V>(left, right)) continue;
            const joined = rule.merge(key, left, right);
            if (sameFact<V>(left, joined)) continue;
            exchangeRow(this.values, slot, joined);
            changed = true;
        }
        for (let index = this.mark; index < end; index += 1) {
            const key = facts.keyAt(index);
            const slot = this.keys.count();
            if (this.keys.insert(key.position, 0, slot) !== null) continue;
            // Earlier paths did not touch this key. The first write remembers its incoming value.
            const before = facts.before(index);
            const right = facts.get(key);
            const joined = this.reached && !sameFact<V>(before, right) ? rule.merge(key, before, right) : right;
            appendRow(this.values, joined);
            if (!sameFact<V>(before, joined)) changed = true;
        }
        this.reached = true;
        return changed;
    }

    resume(facts: mut<Facts<K, V>>): boolean {
        facts.undo(this.mark);
        if (!this.reached) return false;
        for (let slot: uint32 = 0; slot < this.keys.count(); slot += 1) {
            const key = new Id<K>(this.keys.leftAt(slot));
            facts.set(key, rowAt(this.values, slot));
        }
        return true;
    }
}
