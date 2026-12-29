function invoke(k: owned<() => int32>): int32 {
    const f = move(k);
    return f();
}
export function run(x: int32): int32 {
    const c: () => int32 = () => x;
    return invoke(move(c));
}