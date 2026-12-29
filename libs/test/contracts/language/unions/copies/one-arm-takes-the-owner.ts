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
function take(item: owned<Arc<Token>>): void {}
function work(count: Arc<Atomic<int32>>, present: boolean, use: boolean): void {
    const next = maybe(count, present);
    if (next === null) return;
    if (use) take(move(next));
}
export function run(present: boolean, use: boolean): int32 {
    const count = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    work(count, present, use);
    return count.value.load();
}