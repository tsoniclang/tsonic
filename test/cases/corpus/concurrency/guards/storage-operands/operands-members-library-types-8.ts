function f(m: Mutex<int32>): void { using a = m.lock(); const k = (): void => { a.value; }; }
export function main(): void {}