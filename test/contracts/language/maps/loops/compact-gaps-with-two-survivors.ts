import { Map } from "common:collections";
export function run(grow: boolean): int32 {
    let m = new Map<int32, int32>();
    for (let i: int32 = 1; i <= 5; i += 1) m.set(i, i * 10);
    m.remove(2); m.remove(3); m.remove(5);
    if (grow) m.reserve(40);
    m.set(2, 22);
    if (m.len() !== 3 || m.containsKey(3) || m[4] !== 40 || m[2] !== 22) return -1;
    let order: int32 = 0;
    for (const entry of m) order = order * 10 + entry.key;
    return order;
}