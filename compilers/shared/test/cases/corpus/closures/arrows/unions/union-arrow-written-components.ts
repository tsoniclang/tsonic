type NumberFn = (x: int32) => int32;
type TruthFn = (b: boolean) => boolean;
export function run(n: int32): int32 {
    const f: NumberFn | TruthFn = (x: int32) => x + 1;
    if (is<NumberFn>(f)) return f(n);
    return 0;
}