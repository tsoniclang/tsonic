function f(m: Shared<int32>): void { inc(m.value); }
function inc(x: mut<int32>): void { x += 1; }
export function main(): void {}