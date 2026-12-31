import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Position, start } from "common:text";
class Token {
    count: Arc<Atomic<int32>>;
    constructor(count: owned<Arc<Atomic<int32>>>) { this.count = move(count); }
    @drop end(this: mut<Token>): void { this.count.value.store(this.count.value.load() + 1); }
}
function make(text: string, present: boolean): Position | null {
    if (!present) return null;
    return text.start().next();
}
function use(value: owned<Position>): int32 { return (value.code() ?? 0) === 98 ? 7 : 2; }
function* read(count: owned<Arc<Atomic<int32>>>, present: owned<boolean>, text: owned<string>): Sequence<int32> {
    const marker = new Token(count.clone());
    const next = make(text, present);
    yield 1;
    if (next === null) { yield 0; return; }
    yield use(next);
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