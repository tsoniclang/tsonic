function f(m: Mutex<int32>): void { while (ask()) { using a = m.lock(); } }
function ask(): boolean { return true; }
export function main(): void {}