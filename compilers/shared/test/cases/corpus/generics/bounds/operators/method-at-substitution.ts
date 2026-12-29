class Other {}
class L {
    static [operators.add]<T extends Copy>(a: L, b: T): int32 { return 17; }
}
function calculate<L extends Add<R, int32>, R>(a: L, b: R): int32 { return a + b; }
export function run(): int32 {
    const a = new L();
    const b = new Other();
    return calculate<L, Other>(a, b);
}
