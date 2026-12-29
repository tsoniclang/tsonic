class M<N extends comptime<uint32>> {
    static readonly size: uint32 = 7;
    static readonly total: uint32 = M.size + N;
    static get(): uint32 { return M.total; }
}
export function run(): uint32 { return M.get(); }