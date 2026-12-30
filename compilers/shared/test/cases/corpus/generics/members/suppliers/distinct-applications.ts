interface R<U> {
    m(): int32;
}
type P = R<int32>;
type Q = R<string>;
function call<T extends P & Q>(x: T): int32 {
    return x.m();
}
