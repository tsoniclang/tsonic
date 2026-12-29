import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { operators } from "lang:arithmetic";
interface Rows { [operators.iterate](): origins<Walk, this>; }
class Walk {
    bag: borrow<Bag, bag>;
    i: uint32;
    constructor(bag: Bag) { this.bag = bag; this.i = 0; }
    [operators.next](this: mut<Walk>): borrow<int32 | null, bag> {
        this.bag.note(2);
        if (this.i === this.bag.bad) throw new Error("bad");
        if (this.i === this.bag.items.len()) return null;
        const position = this.i;
        this.i += 1;
        return this.bag.items[position];
    }
    @drop close(this: mut<Walk>): void { this.bag.note(4); }
}
class Bag implements Rows {
    log: Arc<Atomic<int32>>;
    items: int32[];
    bad: uint32;
    constructor(log: owned<Arc<Atomic<int32>>>, items: owned<int32[]>, bad: uint32) {
        this.log = move(log);
        this.items = move(items);
        this.bad = bad;
    }
    note(k: int32): void { this.log.value.store(this.log.value.load() * 10 + k); }
    [operators.iterate](this: Bag): origins<Walk, this> {
        this.note(1);
        if (this.bad === 8) throw new Error("start");
        return new Walk(this);
    }
    @drop close(this: mut<Bag>): void { this.note(3); }
}
function made(log: Arc<Atomic<int32>>, bad: uint32): Bag { return new Bag(log.clone(), [5, 6, 7], bad); }
function sum(bag: Bag): int32 { let all: int32 = 0; for (const item of bag) all = all * 10 + item; return all; }
function general<S extends Rows>(bag: S): int32 { let all: int32 = 0; for (const item of bag) all = all * 10 + item; return all; }
function value(bag: Rows): int32 { let all: int32 = 0; for (const item of bag) all = all * 10 + item; return all; }
export function items(way: int32): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); const bag = made(log, 9); return way === 0 ? sum(bag) : way === 1 ? general(bag) : value(bag); }
export function order(way: int32, bad: uint32): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); try { const bag = made(log, bad); const all = way === 0 ? sum(bag) : way === 1 ? general(bag) : value(bag); } catch (error) { } return log.value.load(); }
export function temporary(bad: uint32): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); try { for (const item of made(log, bad)) { if (item === 6) break; log.value.store(log.value.load() * 10 + item); } log.value.store(log.value.load() * 10 + 8); } catch (error) { log.value.store(log.value.load() * 10 + 9); } return log.value.load(); }
export function left(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); for (const item of made(log, 9)) { if (item === 5) continue; if (item === 6) break; } return log.value.load(); }
export function same(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); return sum(made(log, 1)); }
