function f(m: Mutex<int32>): void { using g = m.lock(); g; }
export function main(): void {}