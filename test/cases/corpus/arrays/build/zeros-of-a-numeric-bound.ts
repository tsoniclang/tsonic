function zeros<T extends int32 | float32, N extends comptime<uint32>>(): T[N] { return new T[N](); }
export function count(): int32 {
    const integers = zeros<int32, 2>();
    const floats = zeros<float32, 4>();
    return integers[1] + int32(floats[3]);
}