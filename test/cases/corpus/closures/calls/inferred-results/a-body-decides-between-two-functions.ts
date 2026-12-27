function on<U extends ImplicitlyCopyable>(call: (a: string) => U): origins<U, call> { return call("a"); }
function on<U extends ImplicitlyCopyable>(a: int32, call: (a: int32) => U): origins<U, call> { return call(a); }
export function run(): int32 { const s: boolean = on(1, a => a > 1); const t: string = on(a => a); return s ? 1 : 2; }