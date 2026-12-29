class Other implements ThreadBound {}
class L implements Add<Other, int32> {
    static [operators.add]<T extends Send & Sync>(a: L, b: T): int32 { return 17; }
}
