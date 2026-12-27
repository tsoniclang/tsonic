class Token {
    count: Shared<Atomic<int32>>;
    constructor(count: owned<Shared<Atomic<int32>>>) { this.count = move(count); }
    @drop end(this: mut<Token>): void { this.count.value.store(this.count.value.load() + 1); }
}
function make(count: Shared<Atomic<int32>>, present: boolean): Shared<Token> | null {
    if (!present) return null;
    return new Shared<Token>(new Token(copy(count)));
}
function use(value: owned<Shared<Token>>): int32 { return value.value.count.value.load() === 0 ? 7 : 2; }
function* read(count: owned<Shared<Atomic<int32>>>, present: owned<boolean>, text: owned<string>): Sequence<int32> {
    const marker = new Token(copy(count));
    const next = make(count, present);
    yield 1;
    if (next === null) { yield 0; return; }
    yield use(move(next));
}
export function run(close: boolean, present: boolean, text: string): int32 {
    const count = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    let n: int32 = 0;
    for (const digit of read(copy(count), present, text)) {
        n = digit;
        if (close) break;
    }
    return 10 * n + count.value.load();
}