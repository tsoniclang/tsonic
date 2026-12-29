class M<N extends comptime<uint32>> {
    private static readonly size: uint32 = N + 1;
}
export function run(): uint32 { return M.size; }