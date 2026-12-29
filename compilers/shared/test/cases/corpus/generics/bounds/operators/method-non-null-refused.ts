class Other {}
class L implements Add<Other | null, int32> {
    static [operators.add]<T extends NonNull>(a: L, b: T): int32 { return 17; }
}
