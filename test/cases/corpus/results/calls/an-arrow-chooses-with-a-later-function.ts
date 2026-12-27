function on<U extends ImplicitlyCopyable>(call: (a: string) => U): origins<U, call> { return call("a"); }
function on<U extends ImplicitlyCopyable>(a: int32, call: (a: int32) => U): origins<U, call> { return call(a); }
export function run(): int32 { const s = on(1, a => later(a)); return on(a => a) === "a" ? s : 0; }
function later(x: int32) { return x + 1; }