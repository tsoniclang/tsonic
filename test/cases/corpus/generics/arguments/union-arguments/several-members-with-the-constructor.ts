class Box<T> { v: T; constructor(v: owned<T>) { this.v = move(v); } }
function f<T>(b: Box<T> | null): boolean { return true; }
export function run(b: Box<int32> | Box<string> | null): boolean { return f(b); }