function f(m: Mutex<int32>, q: boolean): void { if (q) { using a = m.lock(); } using b = m.lock(); }
export function main(): void {}