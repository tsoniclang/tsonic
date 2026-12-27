function f(m: Mutex<int32>, n: Mutex<int32>, b: boolean): void { using g = b ? m.lock() : n.lock(); }
export function main(): void {}