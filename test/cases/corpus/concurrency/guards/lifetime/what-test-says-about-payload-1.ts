function f(m: Mutex<int32 | null>): int32 { using g = m.lock(); if (g.value !== null) { return g.value; } return 1; }
export function main(): void {}