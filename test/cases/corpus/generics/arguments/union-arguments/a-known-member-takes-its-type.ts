class Box<T> { v: T; constructor(v: owned<T>) { this.v = move(v); } }
function two<T, U>(a: Box<T> | Box<U>, b: T): origins<U[], a> { return []; }
function make(n: int32): Box<int32> | Box<string> { if (n > 0) return new Box<int32>(n); return new Box<string>(""); }
export function run(a: int32): uint32 { const x: string[] = two(make(a), a); const y: int32[] = two(make(a), "a"); return x.count + y.count; }