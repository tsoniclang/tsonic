class Token {
    count: Shared<Atomic<int32>>;
    constructor(count: owned<Shared<Atomic<int32>>>) { this.count = move(count); }
    @drop end(this: mut<Token>): void { this.count.value.store(this.count.value.load() + 1); }
}
function maybe(count: Shared<Atomic<int32>>, present: boolean): Shared<Token> | null {
    if (!present) return null;
    return new Shared<Token>(new Token(copy(count)));
}
function fail(bad: boolean): int32 { if (bad) throw new Error("later"); return 1; }
function take(item: owned<Shared<Token>>, n: int32): void { item.value.count.value.store(item.value.count.value.load() + n); }
export function run(bad: boolean): int32 {
    const count = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    const next = maybe(count, true);
    if (next === null) return -1;
    try { take(move(next), fail(bad)); } catch { return count.value.load() + 10; }
    return count.value.load();
}