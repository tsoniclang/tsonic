async function f(m: Mutex<int32>): Task<void> { using g = m.lock(); g.value = 1; }
export function main(): void {}