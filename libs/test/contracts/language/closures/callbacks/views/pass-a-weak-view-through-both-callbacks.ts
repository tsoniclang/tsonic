import { Arc, Weak } from "common:arc";
const seed: int8 = 7;
class View { n: borrow<int8, x>; constructor(x: int8) { this.n = x; } }
type Item = Weak<View>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const owner = new Arc<View>(new View(seed));
    const input: Item = owner.downgrade();
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    const live = result.upgrade();
    if (live === null) return 0;
    return int32(live.value.n);
}