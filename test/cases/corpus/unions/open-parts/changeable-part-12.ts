class B { m: int32; constructor() { this.m = 1; } }
export function f<T>(v: mut<T | B>): mut<T, v> { if (is<B>(v)) for (; ;) {} return v; }