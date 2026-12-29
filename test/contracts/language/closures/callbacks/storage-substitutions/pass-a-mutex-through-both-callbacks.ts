import { Mutex } from "common:mutex";
type Item = Mutex<int32>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const input: Item = new Mutex<int32>(7);
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    let held = result.lock();
    return held.value;
}