class Holder { value: borrow<boolean | int32, x>; constructor(x: boolean | int32) { this.value = x; } }
function read(x: boolean | int32 | string): int32 { return is<int32>(x) ? x : is<boolean>(x) && x ? 1 : 0; }
function take(h: Holder): int32 { const y: borrow<boolean | int32 | string> = h.value; return read(y); }
export function run(): int32 { const a = 5; const b = true; return take(new Holder(a)) + take(new Holder(b)); }