class Other {}
class L implements Add<Other, int32> {
    static [operators.add]<T extends Add>(a: L, b: T): int32 { return 17; }
}
