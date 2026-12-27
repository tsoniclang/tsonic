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
class Box<T> { value:T; constructor(v:owned<T>) { this.value=move(v); } }
function make<T>(v:owned<T>):Shared<T> { return new Shared<T>(move(v)); }
function dup<T>(s:Shared<T>):Shared<T> { return copy(s); }
function up<T>(w:Weak<T>):Shared<T>|null { return w.upgrade(); }
function finish<T>(s:owned<Shared<T>>):void {}
export function wrap():Shared<Box<Item>> { return make(new Box<Item>(new Item(5))); }
export function retain(s:Shared<Box<Item>>):Shared<Box<Item>> { return dup(s); }
export function weak(s:Shared<Box<Item>>):Weak<Box<Item>> { return s.weak(); }
export function get(w:Weak<Box<Item>>):Shared<Box<Item>>|null { return up(w); }
export function close(s:owned<Shared<Box<Item>>>):void { finish(move(s)); }
export function run(): boolean {
    const first = wrap();
    const pending = weak(first);
    const second = retain(first);
    const last = get(pending);
    if (last === null) return false;
    close(move(first));
    close(move(second));
    note(8);
    close(move(last));
    return get(pending) === null;
}
export function events(): int32[] { return notes(); }