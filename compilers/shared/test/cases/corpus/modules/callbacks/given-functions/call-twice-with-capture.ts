function map(xs: int32[], f: (x: int32) => int32): int32[] {
    let ys: int32[] = [];
    for (const n of xs) ys.push(f(n));
    return move(ys);
}
export function run(bias: int32): int32[] {
    return map([1, 2], x => x + bias);
}
