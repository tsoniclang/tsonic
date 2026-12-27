export function f(seed: int32): int32 {
    let state = seed;
    const read = (): int32 => state;
    state += 1;
    return read();
}