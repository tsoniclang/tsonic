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
class Group {
    a: Shared<Item>;
    b: Shared<Item>;
    constructor(a: owned<Shared<Item>>, b: owned<Shared<Item>>) { this.a = move(a); this.b = move(b); }
    @drop release(this:mut<Group>):void { note(3); }
}
@reference class Identity {}
class Ref {
    marker: Identity;
    constructor() { this.marker = new Identity(); }
    @drop release(this:mut<Ref>):void { note(5); }
}
export function ref():Shared<Ref> { return new Shared<Ref>(new Ref()); }
export function consume(s:owned<Shared<Ref>>):void {}
export function group(): Group { return new Group(create(1),create(2)); }
export function nested(): Shared<Group> { return new Shared<Group>(group()); }
export function dropGroup(g:owned<Group>):void {}
export function dropNested(g:owned<Shared<Group>>):void {}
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