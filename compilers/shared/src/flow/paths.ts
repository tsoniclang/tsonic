import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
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

    reachable(): boolean {
        return this.reached;
    }

    // The keys that some path has changed, and their joined values.
    count(): uint32 {
        return this.keys.count();
    }
    key(position: uint32): Id<K> {
        return new Id<K>(this.keys.leftAt(position));
    }
    value(position: uint32): Id<V> | null {
        return rowAt(this.values, position);
    }

    // How many rows the next path looks at if it goes through the changes in force and the known keys.
    private whole(facts: Facts<K, V>): uint32 {
        return facts.mark() - this.mark + this.count();
    }

    // Whether the log since the last path is shorter than that. It is long after a loop that needed several rounds.
    private short(facts: Facts<K, V>): boolean {
        return facts.logged() - this.seen < this.whole(facts);
    }

    // The work of one more path.
    cost(facts: Facts<K, V>): uint32 {
        return this.reached && this.short(facts) ? facts.logged() - this.seen : this.whole(facts);
    }

    // Collect only continuing predecessors. For a loop header, a changed answer requests another round.
    collect<R extends Merge<K, V>>(this: mut<Paths<K, V>>, facts: Facts<K, V>, rule: mut<R>): boolean {
        const end = facts.mark();
        if (end < this.mark) {
            throw new Error("Path starts before its fork");
        }
        let changed = !this.reached;
        // A key that has not changed since the last path has the value that is joined already.
        if (this.reached && this.short(facts)) {
            changed = this.increment(facts, rule);
        } else {
            for (let index = this.mark; index < end; index += 1) {
                const change = facts.changeAt(index);
                if (!facts.gone(change.slot, this.outside)) {
                    this.start(change);
                }
            }
            for (let position: uint32 = 0; position < this.count(); position += 1) {
                const now = facts.get(this.key(position));
                if (!this.reached) {
                    exchangeRow(this.values, position, now);
                } else if (this.meet(position, now, rule)) {
                    changed = true;
                }
            }
        }
        this.reached = true;
        this.seen = facts.logged();
        return changed;
    }

    // The position of the key. Earlier paths did not touch a new one. Its first change remembers the value that they all had.
    private start(this: mut<Paths<K, V>>, change: Change<K, V>): uint32 {
        const slot = this.keys.count();
        const known = this.keys.insert(change.key.position, 0, slot);
        if (known === null) {
            appendRow(this.values, change.before);
        }
        return known ?? slot;
    }

    // True if the joined value has changed.
    private meet<R extends Merge<K, V>>(
        this: mut<Paths<K, V>>,
        position: uint32,
        right: Id<V> | null,
        rule: mut<R>,
    ): boolean {
        const left: Id<V> | null = rowAt(this.values, position);
        if (sameFact<V>(left, right)) {
            return false;
        }
        const key = this.key(position);
        const joined = rule.merge(key, left, right);
        exchangeRow(this.values, position, joined);
        return !sameFact<V>(left, joined);
    }

    // Restoring a fork and following one edge can touch the same key
    // several times. Join only the value that reaches this destination.
    private increment<R extends Merge<K, V>>(this: mut<Paths<K, V>>, facts: Facts<K, V>, rule: mut<R>): boolean {
        let changed = false;
        let touched = new PairIndex();
        for (let index = this.seen; index < facts.logged(); index += 1) {
            const change = facts.loggedAt(index);
            if (facts.gone(change.slot, this.outside)) {
                continue;
            }
            if (touched.insert(change.slot, 0, 0) !== null) {
                continue;
            }
            const position = this.start(change);
            if (this.meet(position, facts.get(change.key), rule)) {
                changed = true;
            }
        }
        return changed;
    }

    resume(facts: mut<Facts<K, V>>): boolean {
        facts.undo(this.mark);
        if (!this.reached) {
            return false;
        }
        for (let slot: uint32 = 0; slot < this.keys.count(); slot += 1) {
            const key = new Id<K>(this.keys.leftAt(slot));
            facts.set(key, rowAt(this.values, slot));
        }
        return true;
    }
}

// The two answers of a condition, each with what holds if it is the answer.
export class Fork<K, V> {
    yes: Paths<K, V>;
    no: Paths<K, V>;
    private inverted: boolean;

    constructor(mark: uint32) {
        this.yes = new Paths<K, V>(mark);
        this.no = new Paths<K, V>(mark);
        this.inverted = false;
    }

    reverse(this: mut<Fork<K, V>>): void {
        this.inverted = !this.inverted;
    }

    // False if the condition never has this answer.
    enter(facts: mut<Facts<K, V>>, positive: boolean): boolean {
        return positive !== this.inverted ? this.yes.resume(facts) : this.no.resume(facts);
    }
}

// A destination behind the operation at this position.
export function pathsOutside<K, V>(mark: uint32, position: uint32): Paths<K, V> {
    let result = new Paths<K, V>(mark);
    result.outside = position;
    return move(result);
}
