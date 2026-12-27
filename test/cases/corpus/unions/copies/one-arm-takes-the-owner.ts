class Token {
    count: Shared<Atomic<int32>>;
    constructor(count: owned<Shared<Atomic<int32>>>) { this.count = move(count); }
    @drop end(this: mut<Token>): void { this.count.value.store(this.count.value.load() + 1); }
}
function maybe(count: Shared<Atomic<int32>>, present: boolean): Shared<Token> | null {
    if (!present) return null;
    return new Shared<Token>(new Token(copy(count)));
}
function take(item: owned<Shared<Token>>): void {}
function work(count: Shared<Atomic<int32>>, present: boolean, use: boolean): void {
    const next = maybe(count, present);
    if (next === null) return;
    if (use) take(move(next));
}
export function run(present: boolean, use: boolean): int32 {
    const count = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    work(count, present, use);
    return count.value.load();
}