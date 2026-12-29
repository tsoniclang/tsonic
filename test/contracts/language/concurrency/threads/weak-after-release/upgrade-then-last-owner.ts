import { Arc, Weak } from "common:arc";
import { Atomic } from "common:atomic";
import { record as note, notes } from "./boundary";
class Item {
    count: Atomic<int32>;
    constructor(n: int32) { this.count = new Atomic<int32>(n); }
    @drop close(this: mut<Item>): void { note(this.count.load()); }
}
export function create(n: int32): Arc<Item> { return new Arc<Item>(new Item(n)); }
export function duplicate(s: Arc<Item>): Arc<Item> { return s.clone(); }
export function transfer(s: owned<Arc<Item>>): Arc<Item> { return move(s); }
export function release(s: owned<Arc<Item>>): void {}
export function observe(s: Arc<Item>): Weak<Item> { return s.downgrade(); }
export function acquire(w: Weak<Item>): Arc<Item> | null { return w.upgrade(); }
export function read(s: Arc<Item>): int32 { return s.value.count.load(); }
export function write(s: Arc<Item>, value: int32): void { s.value.count.store(value); }
export function run(): boolean {
    const first = create(41);
    const weak = observe(first);
    const moved = transfer(duplicate(first));
    write(moved, 42);
    if (read(first) !== 42) return false;
    const last = acquire(weak);
    if (last === null) return false;
    release(move(first));
    release(move(moved));
    note(8);
    if (read(last) !== 42) return false;
    const other = create(7);
    release(move(last));
    note(9);
    if (acquire(weak) !== null) return false;
    release(move(other));
    return acquire(weak) === null;
}
export function events(): int32[] { return notes(); }