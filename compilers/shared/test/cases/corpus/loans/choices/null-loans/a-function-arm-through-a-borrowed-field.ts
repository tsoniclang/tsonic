type Getter = () => int32;
type U = Getter | string | null;
class Holder { value: borrow<U, x>; constructor(x: U) { this.value = x; } }
function read(x: U): int32 { return is<Getter>(x) ? x() : x === null ? 1 : 2; }
function twice(x: U): int32 { const h = new Holder(x); return read(h.value) + read(h.value); }
function get(): int32 { return 12; }
export function run(): int32 { return twice(get) + twice(null) + twice("t"); }