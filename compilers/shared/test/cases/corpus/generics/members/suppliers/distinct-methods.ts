interface P {
    m(): int32;
}
interface Q {
    m(): int32;
}
function call<T extends P & Q>(x: T): int32 {
    return x.m();
}
