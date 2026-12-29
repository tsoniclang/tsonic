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
class Box<T> { value:T; constructor(v:owned<T>) { this.value=move(v); } }
function make<T>(v:owned<T>):Arc<T> { return new Arc<T>(move(v)); }
function dup<T>(s:Arc<T>):Arc<T> { return s.clone(); }
function up<T>(w:Weak<T>):Arc<T>|null { return w.upgrade(); }
function finish<T>(s:owned<Arc<T>>):void {}
export function wrap():Arc<Box<Item>> { return make(new Box<Item>(new Item(5))); }
export function retain(s:Arc<Box<Item>>):Arc<Box<Item>> { return dup(s); }
export function weak(s:Arc<Box<Item>>):Weak<Box<Item>> { return s.downgrade(); }
export function get(w:Weak<Box<Item>>):Arc<Box<Item>>|null { return up(w); }
export function close(s:owned<Arc<Box<Item>>>):void { finish(move(s)); }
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