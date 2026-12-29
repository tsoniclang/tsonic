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
class Group {
    a: Arc<Item>;
    b: Arc<Item>;
    constructor(a: owned<Arc<Item>>, b: owned<Arc<Item>>) { this.a = move(a); this.b = move(b); }
    @drop release(this:mut<Group>):void { note(3); }
}
@reference class Identity {}
class Ref {
    marker: Identity;
    constructor() { this.marker = new Identity(); }
    @drop release(this:mut<Ref>):void { note(5); }
}
export function ref():Arc<Ref> { return new Arc<Ref>(new Ref()); }
export function consume(s:owned<Arc<Ref>>):void {}
export function group(): Group { return new Group(create(1),create(2)); }
export function nested(): Arc<Group> { return new Arc<Group>(group()); }
export function dropGroup(g:owned<Group>):void {}
export function dropNested(g:owned<Arc<Group>>):void {}
export function run(): boolean {
    consume(ref());
    const pair = group();
    const weak = observe(pair.a);
    const owner = nested();
    const inside = observe(owner.value.a);
    dropGroup(move(pair));
    note(9);
    dropNested(move(owner));
    return acquire(weak) === null && acquire(inside) === null;
}
export function events(): int32[] { return notes(); }