import { Arc } from "common:arc";
class P { n: int32; constructor(n: int32) { this.n = n; } }
type Item = Arc<P>[2];
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const input: Item = [new Arc<P>(new P(2)), new Arc<P>(new P(5))];
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    return result[0].value.n + result[1].value.n;
}