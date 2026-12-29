interface Box<T> { read(): T; }
export function f<T extends Box<(int32)>>(x: T): int32 { return x.read(); }