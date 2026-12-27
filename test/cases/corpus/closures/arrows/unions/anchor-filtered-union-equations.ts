type Choice<T, U> = ((x: T, y: int32) => int32) | ((x: boolean, y: int32) => origins<U, y>);
function direct<T, U>(fn: Choice<T, U>, n: int32): origins<U, n> {
    if (is<(x: boolean, y: int32) => origins<U, y>>(fn)) return fn(true, n);
    throw new Error("wrong arm");
}
function call<T, U>(fn: Choice<T, U>, seed: T, n: int32): origins<U, n> {
    return direct<T, U>(fn, n);
}
function reverse<T, U>(seed: T, fn: Choice<T, U>, n: int32): origins<U, n> {
    return direct<T, U>(fn, n);
}
export function run(n: int32): int32 {
    const a = direct<int8>((x: boolean, y): int32 => x ? y + 1 : 0, n);
    const b = call((x: boolean, y): int32 => y + 2, int8(2), n);
    const c = reverse(int8(2), (x: boolean, y): int32 => y + 3, n);
    const d = call((x: boolean, y): int32 => y + 4, 2, n);
    return 1000 * a + 100 * b + 10 * c + d;
}