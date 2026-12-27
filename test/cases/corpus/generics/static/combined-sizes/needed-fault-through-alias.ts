class M<N extends comptime<uint32>> {
    static readonly bad = checked(N - 1);
    static readonly total = M.bad * 2;
    row(): int32[M.total] { return new int32[M.total](); }
}
export function run(): uint32 { return new M<0>().row().slice(0).count; }