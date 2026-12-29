// The order has a plain right operand.
class L implements Add<int32, int32> {
    static [operators.add]<T extends Plain>(a: L, b: T): int32 { return 17; }
}
function calculate<L extends Add<R, int32>, R>(a: L, b: R): int32 { return a + b; }
export function run(): int32 { return calculate(new L(), int32(8)); }
