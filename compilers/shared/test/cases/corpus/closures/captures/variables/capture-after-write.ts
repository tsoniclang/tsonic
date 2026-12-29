export function f(seed: int32): int32 {
    let state = seed;
    state += 1;
    const read = (): int32 => state;
    return read();
}