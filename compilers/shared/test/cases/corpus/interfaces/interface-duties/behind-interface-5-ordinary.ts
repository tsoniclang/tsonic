function g(): int32 { return 1; }
export function e<T>(t: owned<T>): int32 { g(); return 1; }
function request(v: owned<int32>): int32 { return e<int32>(move(v)); }
