import { record as note, notes } from "./boundary";
class Item {
    count: Atomic<int32>;
    constructor(n: int32) { this.count = new Atomic<int32>(n); }
    @drop close(this: mut<Item>): void { note(this.count.load()); }
}
export function create(n: int32): Shared<Item> { return new Shared<Item>(new Item(n)); }
export function duplicate(s: Shared<Item>): Shared<Item> { return copy(s); }
export function transfer(s: owned<Shared<Item>>): Shared<Item> { return move(s); }
export function release(s: owned<Shared<Item>>): void {}
export function observe(s: Shared<Item>): Weak<Item> { return s.weak(); }
export function acquire(w: Weak<Item>): Shared<Item> | null { return w.upgrade(); }
export function read(s: Shared<Item>): int32 { return s.value.count.load(); }
export function write(s: Shared<Item>, value: int32): void { s.value.count.store(value); }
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