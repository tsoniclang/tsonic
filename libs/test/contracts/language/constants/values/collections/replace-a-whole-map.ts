import { Map } from "common:collections";
function compute(): int32 {
    let m = new Map<int32, int32>();
    m.set(1, 42);
    let next = new Map<int32, int32>();
    next.set(1, 7);
    const old = replace(m, move(next));
    return old[1] * 10 + m[1];
}
const result = compute();
export function run(): int32 { return result; }
export function direct(): int32 { return compute(); }