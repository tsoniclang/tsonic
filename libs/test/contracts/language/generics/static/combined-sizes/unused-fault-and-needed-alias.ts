import { subtract } from "common:checked";
class M<N extends comptime<uint32>> {
    static readonly bad = subtract(N, 1);
    static readonly good = N + 3;
    static readonly total = M.good * 2;
    row(): int32[M.total] { return new int32[M.total](); }
}
export function run(): uint32 { return new M<0>().row().slice(0).len(); }