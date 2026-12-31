function make<N extends comptime<uint32>>() {
    const width = N + 1;
    return new int32[width]();
}

export function run(): uint32 {
    const a: int32[3] = make<2>();
    const b: int32[6] = make<5>();
    let result: uint32 = 0;
    for (const x of a) result += 10;
    for (const y of b) result += 1;
    return result;
}
