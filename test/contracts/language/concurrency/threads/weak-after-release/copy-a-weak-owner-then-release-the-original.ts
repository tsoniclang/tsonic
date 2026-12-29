import { Arc, Weak } from "common:arc";
class Item { n: int32; constructor(n: int32) { this.n = n; } }
function observe(s: Arc<Item>): Weak<Item> { const w = s.downgrade(); return w.clone(); }
function release(s: owned<Arc<Item>>): void {}
function read(w: Weak<Item>): int32 { const live = w.upgrade(); return live === null ? -1 : live.value.n; }
export function run(n: int32): int32 {
    const owner = new Arc<Item>(new Item(n));
    const observer = observe(owner);
    const live = read(observer);
    release(move(owner));
    return read(observer) === -1 ? live : -2;
}