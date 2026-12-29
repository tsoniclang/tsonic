function go<U extends Copy>(call: () => U): origins<U, call> { return call(); }
function go<U extends Copy>(call: (a: int32) => U): origins<U, call> { return call(1); }
export function run(): int32 { return go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go(() => go((x) => x))))))))))))); }