function f(m: Mutex<int32>): void { using g = m.lock(); const h = move(g); }
export function main(): void {}