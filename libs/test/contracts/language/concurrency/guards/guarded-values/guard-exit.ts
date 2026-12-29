import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
export function create(n: int32): Mutex<int32> { return new Mutex<int32>(n); }
export function flag(): Atomic<int32> { return new Atomic<int32>(0); }
export function mark(a: Atomic<int32>, n: int32): void { a.store(n); }
export function observe(a: Atomic<int32>): int32 { return a.load(); }
export function hold(m: Mutex<int32>, gate: Atomic<int32>): int32 {
    let guard = m.lock();
    guard.value += 1;
    while (gate.load() === 0) {}
    return guard.value;
}
export function update(m: Mutex<int32>, d: int32): int32 {
    let guard = m.lock();
    guard.value += 1;
    return guard.value / d;
}
export function pair(a: Mutex<int32>, b: Mutex<int32>): int32 {
    let first = a.lock();
    let second = b.lock();
    return first.value + second.value;
}
export function reused(): int32[] {
    const m = create(40);
    const gate = flag();
    const initial = observe(gate);
    const first = update(m, 1);
    mark(gate, 1);
    const taken = hold(m, gate);
    const next = update(m, 1);
    try { update(m, 0); return []; } catch {}
    return [initial, first, taken, next, update(m, 1)];
}
export function failed(): void { update(create(40), 0); }
export function reentered(): int32 {
    const m = create(1);
    try { pair(m, m); } catch { return update(m, 1); }
    return 0;
}