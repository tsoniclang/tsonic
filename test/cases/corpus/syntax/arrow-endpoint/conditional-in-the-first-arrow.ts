export function run(first: boolean, n: int32): int32 {
    const choose: (x: int32) => int32 = first
        ? (x): int32 => x > 0 ? 1 : 2
        : (x): int32 => 3;
    return choose(n);
}