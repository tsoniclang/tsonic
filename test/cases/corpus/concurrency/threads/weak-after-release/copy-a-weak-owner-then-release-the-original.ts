class Item { n: int32; constructor(n: int32) { this.n = n; } }
function observe(s: Shared<Item>): Weak<Item> { const w = s.weak(); return copy(w); }
function release(s: owned<Shared<Item>>): void {}
function read(w: Weak<Item>): int32 { const live = w.upgrade(); return live === null ? -1 : live.value.n; }
export function run(n: int32): int32 {
    const owner = new Shared<Item>(new Item(n));
    const observer = observe(owner);
    const live = read(observer);
    release(move(owner));
    return read(observer) === -1 ? live : -2;
}