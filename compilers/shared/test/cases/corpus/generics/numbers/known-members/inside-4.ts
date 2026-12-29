function f<T>(x: T | uint8 | int16): T { throw new Error("x"); }
export function g(): int32 { return f(-1); }