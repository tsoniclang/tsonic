function go<U extends ImplicitlyCopyable>(call: () => U): origins<U, call> { return call(); }
function go<U extends ImplicitlyCopyable>(call: (a: int32) => U): origins<U, call> { return call(1); }
export function run(): int32 { return go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go((x) => x))))))))))))); }