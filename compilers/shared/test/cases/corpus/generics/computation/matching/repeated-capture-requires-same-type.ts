class Pair<Left, Right> {}
type Same<X> = X extends Pair<infer T, infer T> ? T : int16;
export function run(): int32 {
    const a0: Same<Pair<int32, int32>> = 2;
    const a: int32 = a0;
    const b0: Same<Pair<int32, string>> = 3;
    const b: int16 = b0;
    return a + int32(b);
}
