import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
export function run(): boolean {
    const small = new Atomic<uint8>(3);
    const maybe = new Arc<uint8 | null>(4);
    const number = new Mutex<float64>(1);
    let g = number.lock();
    return small.load() === 3 && maybe.value !== null && maybe.value === 4 && g.value === 1.0;
}