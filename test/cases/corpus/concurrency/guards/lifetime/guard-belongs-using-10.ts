function see(n: int32): int32 { return n; }
function f(m: Mutex<int32>): void { using a = (m.lock()); see(m.lock().value); }
export function main(): void {}