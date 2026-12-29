import { Mutex } from "common:mutex";
const seed: int8 = 7;
class View { n: borrow<int8, x>; constructor(x: int8) { this.n = x; } }
type Item = Mutex<View>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const input: Item = new Mutex<View>(new View(seed));
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    let held = result.lock();
    return int32(held.value.n);
}