// int32 belongs to the admitted domain.
class L implements Add<int32, int32> {
    static [operators.add]<T extends int32 | int16>(a: L, b: T): int32 { return 17; }
}
function calculate<L extends Add<R, int32>, R>(a: L, b: R): int32 { return a + b; }
export function run(): int32 { return calculate(new L(), int32(4)); }
