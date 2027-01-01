import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../support/generated-program.mjs";

test("an enclosing product forwards collection policies and matches a key used only by members", () => {
    const code = run(`class Key<T> {
    offset: uint32;
    constructor(at: uint32) { this.offset = at; }
}
class Buffer<T> {
    values: T[];
    constructor() { this.values = []; }
}
function count<T>(items: Buffer<T>): uint32 { return items.values.len(); }
function add<T>(items: mut<Buffer<T>>, value: owned<T>): void {
    items.values.push(move(value));
}
class Shelf<T> {
    items: Buffer<T>;
    constructor() { this.items = new Buffer<T>(); }
    insert(this: mut<Shelf<T>>, value: owned<T>): Key<T> {
        const at = count(this.items);
        add(this.items, move(value));
        return new Key<T>(at);
    }
    contains(key: Key<T>): boolean { return key.offset < count(this.items); }
}
export function main(): void {
    let flags = new Shelf<boolean>();
    let numbers = new Shelf<int32>();
    const first = flags.insert(true);
    const second = numbers.insert(9);
    if (!flags.contains(first) || !numbers.contains(second)) throw new Error("missing");
    if (!flags.items.values[first.offset] || numbers.items.values[second.offset] !== 9) throw new Error("value");
}`);
    assert.equal(code.match(/internal struct Shelf\b/g)?.length, 1);
    assert.match(code, /struct Shelf<T, TItems>/);
    assert.match(code, /Buffer<T, TItems> _items/);
    assert.match(code, /Key<T> Insert\(T value\)/);
    assert.match(code, /bool Contains\(in Key<T> key\)/);
    assert.match(code, /Add<T, TItems>\(/);
});
