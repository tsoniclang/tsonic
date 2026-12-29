function f<T>(x: T | int8): T { throw new Error("x"); }
export function g(): int32 { return f(-128); }