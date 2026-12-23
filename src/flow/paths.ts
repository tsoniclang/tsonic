import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Error, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt } from "../platform/list.js";
import { type Change, type Facts, sameFact } from "./facts.js";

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
    // The length of the log when the last path was collected.
    private seen: uint32;
    // Keys that end before this position are left out.
    outside: uint32;

    constructor(mark: uint32) {
        this.mark = mark;
        this.reached = false;
        this.seen = 0;
        this.outside = 0;
        this.keys = new PairIndex();
        this.values = createList<Id<V> | null>();
    }

    reachable(): boolean { return this.reached; }

    // The keys that some path has changed, and their joined values.
    count(): uint32 { return this.keys.count(); }
    key(position: uint32): Id<K> { return new Id<K>(this.keys.leftAt(position)); }
    value(position: uint32): Id<V> | null { return rowAt(this.values, position); }

    // The work of one more path.
    cost(facts: Facts<K, V>): uint32 { return this.reached ? facts.logged() - this.seen : facts.mark() - this.mark; }

    // Collect only continuing predecessors. For a loop header, a changed answer requests another round.
    collect<R extends Merge<K, V>>(this: mut<Paths<K, V>>, facts: Facts<K, V>, rule: mut<R>): boolean {
        const end = facts.mark();
        if (end < this.mark) throw new Error("Path starts before its fork");
        let changed = !this.reached;
        // A key that has not changed since the last path has the value that is joined already.
        if (this.reached) {
            for (let index = this.seen; index < facts.logged(); index += 1) {
                const change = facts.loggedAt(index);
                if (!facts.gone(change.slot, this.outside) && this.add(change, facts, rule)) changed = true;
            }
        } else {
            for (let index = this.mark; index < end; index += 1) {
                const change = facts.changeAt(index);
                if (!facts.gone(change.slot, this.outside)) this.start(change, facts);
            }
        }
        this.reached = true;
        this.seen = facts.logged();
        return changed;
    }

    // Of the first path.
    private start(this: mut<Paths<K, V>>, change: Change<K, V>, facts: Facts<K, V>): void {
        const slot = this.keys.count();
        if (this.keys.insert(change.key.position, 0, slot) === null) appendRow(this.values, facts.get(change.key));
    }

    // True if the joined value has changed.
    private add<R extends Merge<K, V>>(this: mut<Paths<K, V>>, change: Change<K, V>, facts: Facts<K, V>, rule: mut<R>): boolean {
        const key = change.key;
        const slot = this.keys.count();
        const known = this.keys.insert(key.position, 0, slot);
        // Earlier paths did not touch a new key. Its first change remembers the value that they all had.
        const left: Id<V> | null = known === null ? change.before : rowAt(this.values, known);
        const right = facts.get(key);
        const joined = sameFact<V>(left, right) ? left : rule.merge(key, left, right);
        if (known === null) appendRow(this.values, joined);
        else exchangeRow(this.values, known, joined);
        return !sameFact<V>(left, joined);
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

// A destination behind the operation at this position.
export function pathsOutside<K, V>(mark: uint32, position: uint32): Paths<K, V> {
    let result = new Paths<K, V>(mark);
    result.outside = position;
    return move(result);
}
