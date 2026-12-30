export function f<T extends & | (int32 | uint8)>(x: T): T { return x; }
