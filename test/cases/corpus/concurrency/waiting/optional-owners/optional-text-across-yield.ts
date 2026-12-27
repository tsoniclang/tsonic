class Token {
    count: Shared<Atomic<int32>>;
    constructor(count: owned<Shared<Atomic<int32>>>) { this.count = move(count); }
    @drop end(this: mut<Token>): void { this.count.value.store(this.count.value.load() + 1); }
}
function make(text: string, present: boolean): string | null {
    if (!present) return null;
    return text + text;
}
function use(value: owned<string>): int32 { return value.characterCount === 80 ? 7 : 2; }
function* read(count: owned<Shared<Atomic<int32>>>, present: owned<boolean>, text: owned<string>): Sequence<int32> {
    const marker = new Token(copy(count));
    const next = make(text, present);
    yield 1;
    if (next === null) { yield 0; return; }
    yield use(next);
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