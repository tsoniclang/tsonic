function f(m: Mutex<int32>): void { using a = m.lock(); a = 1; }
export function main(): void {}