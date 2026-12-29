import { Mutex } from "common:mutex";
function lock<T extends Copy>(m: Mutex<T | null>, value: T): int32 {
    let g = m.lock();
    if (g.value !== null) return 1;
    g.value = value;
    return g.value === null ? -1 : 2;
}
export function run(): int32 {
    const m = new Mutex<int32 | null>(null);
    return lock<int32>(m, 5) * 10 + lock<int32>(m, 6);
}