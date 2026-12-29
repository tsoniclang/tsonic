class Other {}
class L implements Add<Other, int32> {
    static [operators.add]<T extends int32 | int16>(a: L, b: T): int32 { return 17; }
}
