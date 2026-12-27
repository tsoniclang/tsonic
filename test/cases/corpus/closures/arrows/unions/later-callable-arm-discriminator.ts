function combine<T, U extends Copyable, V>(first: ((x: U) => int32) | ((x: boolean) => V),
        second: ((x: T) => int8) | ((x: boolean) => U), seed: T): origins<V, first> {
    if (is<(x: boolean) => U>(second) && is<(x: boolean) => V>(first)) {
        second(true);
        return first(false);
    }
    throw new Error("wrong arm");
}
export function run(seed: int32): int32 {
    const a = (x: boolean): int32 => x ? 0 : seed + 5;
    const b = (x: boolean): int8 => { if (!x) throw new Error("wrong input"); return 1; };
    return combine(a, b, seed);
}