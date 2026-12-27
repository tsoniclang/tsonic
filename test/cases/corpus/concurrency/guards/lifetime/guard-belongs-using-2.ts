function see(n: int32): int32 { return n; }
function f(m: Mutex<int32>): void { using a = m.lock(); a.value = 2; see(a.value); a.value += 1; }
export function main(): void {}