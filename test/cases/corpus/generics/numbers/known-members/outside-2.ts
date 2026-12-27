function f<T>(x: uint8 | T): T { throw new Error("x"); }
export function g(): int32 { return f(256); }