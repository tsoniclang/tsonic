const flag = ready();
function ready(): boolean { return true; }
function g<T>(x: T): int32 { if (flag) return 33; }
const out = g(true);
export function f(): int32 { return out; }