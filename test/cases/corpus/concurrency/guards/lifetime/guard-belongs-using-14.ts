function f(m: Mutex<int32>): void { const k = (): void => { using a = m.lock(); }; using b = m.lock(); k(); }
export function main(): void {}