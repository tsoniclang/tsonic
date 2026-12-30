function make<N extends comptime<uint32>>() {
    let base = N;
    const width = base + 1;
    return new int32[width]();
}
export function run(): void {
    make<3>();
}
