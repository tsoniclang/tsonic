import { Arc, Weak } from "common:arc";
class P { n: int32; constructor(n: int32) { this.n = n; } }
type Item = Weak<P>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const owner = new Arc<P>(new P(7));
    const input: Item = owner.downgrade();
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    const live = result.upgrade();
    if (live === null) return 0;
    return live.value.n;
}