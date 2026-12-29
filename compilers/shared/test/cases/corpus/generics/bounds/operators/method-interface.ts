interface Named { n(): int32; }
class Other implements Named { n(): int32 { return 1; } }
class L implements Add<Other, int32> {
    static [operators.add]<T extends Named>(a: L, b: T): int32 { return 17; }
}
function calculate<L extends Add<R, int32>, R>(a: L, b: R): int32 { return a + b; }
export function run(): int32 { return calculate(new L(), new Other()); }
