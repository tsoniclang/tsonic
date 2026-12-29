import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Token {
    count: Arc<Atomic<int32>>;
    constructor(count: owned<Arc<Atomic<int32>>>) { this.count = move(count); }
    @drop end(this: mut<Token>): void { this.count.value.store(this.count.value.load() + 1); }
}
function make(count: Arc<Atomic<int32>>, present: boolean): Arc<Token> | null {
    if (!present) return null;
    return new Arc<Token>(new Token(count.clone()));
}
function use(value: owned<Arc<Token>>): int32 { return value.value.count.value.load() === 0 ? 7 : 2; }
function* read(count: owned<Arc<Atomic<int32>>>, present: owned<boolean>, text: owned<string>): Sequence<int32> {
    const marker = new Token(count.clone());
    const next = make(count, present);
    yield 1;
    if (next === null) { yield 0; return; }
    yield use(move(next));
}
export function run(close: boolean, present: boolean, text: string): int32 {
    const count = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    let n: int32 = 0;
    for (const digit of read(count.clone(), present, text)) {
        n = digit;
        if (close) break;
    }
    return 10 * n + count.value.load();
}