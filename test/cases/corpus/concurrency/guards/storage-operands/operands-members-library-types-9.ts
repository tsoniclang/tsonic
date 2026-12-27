function f(m: Mutex<int32>): void { using a = m.lock(); (a).value = 3; }
export function main(): void {}