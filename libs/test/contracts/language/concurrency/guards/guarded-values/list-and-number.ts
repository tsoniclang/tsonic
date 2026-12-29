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
export function names(): Mutex<string[]> { return new Mutex<string[]>(["a"]); }
export function name(m: Mutex<string[]>, text: string): uint32 { let guard = m.lock(); guard.value.push(text); return guard.value.len(); }
export function append(): uint32 { return name(names(), "b"); }
export function change(): int32[] { const m = create(1); return [update(m, 1), update(m, 1)]; }