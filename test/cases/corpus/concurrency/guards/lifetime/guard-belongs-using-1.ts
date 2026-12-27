function f(m: Mutex<int32>): void { using a = m.lock(); const b = a; }
export function main(): void {}