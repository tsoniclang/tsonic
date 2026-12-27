function call(k: owned<() => int32>): int32 { return k(); }
function f(m: Mutex<int32>): void { using g = m.lock(); call(move((): int32 => g.value)); }
export function main(): void {}