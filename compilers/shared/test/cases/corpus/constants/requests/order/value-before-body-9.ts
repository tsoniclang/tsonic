const out = ((x: int32): int32 => { if (flag) return x; })(3);
const flag = ready();
function ready(): boolean { return true; }
export function f(): int32 { return out; }