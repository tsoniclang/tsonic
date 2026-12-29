class Box<T> { v: T; constructor(v: owned<T>) { this.v = move(v); } }
function get<T extends Clone>(b: Box<T | null>, other: T): origins<T, b | other> { return (b.v ?? other).clone(); }
export function run(a: int32): int32 { const b: int32 | null = a > 0 ? a : null; const c = [new Box<int32 | null>(b)]; return get(new Box<int32 | null>(b), 5) + get(c[0], 6); }