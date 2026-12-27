function f(m: Mutex<int32>): void { using g = m.lock(); using h = g; }
export function main(): void {}