import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
function bump(n: mut<int32>): void { n += 1; }
export function run(): int32 {
    const cell = new Mutex<int32>(2);
    const shared = new Arc<() => int32>((): int32 => 5);
    const callback = new Mutex<() => int32>((): int32 => 7);
    let a = cell.lock();
    let b = callback.lock();
    (a).value = 3;
    bump(a.value);
    return a.value * 100 + shared.value() * 10 + b.value();
}