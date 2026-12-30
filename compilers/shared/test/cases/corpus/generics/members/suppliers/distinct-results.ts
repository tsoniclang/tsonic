interface R<U> { m(): U; }
function call<T extends R<int32> & R<string>>(x: T): int32 { return x.m(); }
