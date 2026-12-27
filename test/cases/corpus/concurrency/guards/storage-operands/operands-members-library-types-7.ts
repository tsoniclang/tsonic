function f(m: Mutex<int32>): void { using a = m.lock(); a.foo; }
export function main(): void {}