const out = comptime(compute());
function compute(): int32 { if (flag) return 33; }
const flag = ready();
function ready(): boolean { return true; }
export function f(): int32 { return out; }