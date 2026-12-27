function f(m: Mutex<int32>): void { using g = m.lock(); inc(g.value); }
function inc(x: mut<int32>): void { x += 1; }
export function main(): void {}