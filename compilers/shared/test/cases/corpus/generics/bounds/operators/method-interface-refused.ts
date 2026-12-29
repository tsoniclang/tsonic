interface Named { n(): int32; }
class Other {}
class L implements Add<Other, int32> {
    static [operators.add]<T extends Named>(a: L, b: T): int32 { return 17; }
}
