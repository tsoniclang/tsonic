interface R<U> {
    m(): int32;
}
type P = R<int32>;
type Q = R<int32>;
class Item implements R<int32> {
    m(): int32 {
        return 8;
    }
}
function call<T extends P & Q>(x: T): int32 {
    return x.m();
}
export function run(): int32 {
    return call(new Item());
}
