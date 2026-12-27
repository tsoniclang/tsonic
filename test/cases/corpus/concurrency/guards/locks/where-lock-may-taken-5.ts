function f(m: Mutex<int32>): void { for (using g = m.lock(); true; ) {} }
export function main(): void {}