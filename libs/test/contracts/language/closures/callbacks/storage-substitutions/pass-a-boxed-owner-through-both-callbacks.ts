import { Arc } from "common:arc";
class P { n: int32; constructor(n: int32) { this.n = n; } }
class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
type Item = Box<Arc<P>>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const input: Item = new Box<Arc<P>>(new Arc<P>(new P(7)));
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    return result.item.value.n;
}