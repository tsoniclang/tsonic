function f(m: Mutex<uint8>): void { using g = m.lock(); g.value = 3; }
export function main(): void {}