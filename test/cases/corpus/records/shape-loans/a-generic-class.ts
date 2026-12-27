class Box<T> { p: int32; v: T; constructor(v: owned<T>) { this.p = 0; this.v = move(v); } }
function f(x: Box<int32> | Box<string> | { v: int32 }): int32 { return has<{ v: int32 }>(x) ? x.v : 0; }
export function run(): int32 { return f(new Box<int32>(1)) * 100 + f(new Box<string>("a")) * 10 + f({ v: 2 }); }