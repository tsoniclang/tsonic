function f(m: Mutex<() => int32>): int32 { using g = m.lock(); return g.value(); }
export function main(): void {}