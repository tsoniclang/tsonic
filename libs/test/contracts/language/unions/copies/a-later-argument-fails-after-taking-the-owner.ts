import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Token {
    count: Arc<Atomic<int32>>;
    constructor(count: owned<Arc<Atomic<int32>>>) { this.count = move(count); }
    @drop end(this: mut<Token>): void { this.count.value.store(this.count.value.load() + 1); }
}
function maybe(count: Arc<Atomic<int32>>, present: boolean): Arc<Token> | null {
    if (!present) return null;
    return new Arc<Token>(new Token(count.clone()));
}
function fail(bad: boolean): int32 { if (bad) throw new Error("later"); return 1; }
function take(item: owned<Arc<Token>>, n: int32): void { item.value.count.value.store(item.value.count.value.load() + n); }
export function run(bad: boolean): int32 {
    const count = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    const next = maybe(count, true);
    if (next === null) return -1;
    try { take(move(next), fail(bad)); } catch { return count.value.load() + 10; }
    return count.value.load();
}