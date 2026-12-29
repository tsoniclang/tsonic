const rows: int32[2][2] = comptime(make());
function make(): int32[2][2] { let a = new int32[2][2](); a[0][0] = 1; return move(a); }
class Size<N extends comptime<uint32>> {}
const zero: uint32 = comptime(uint32(make()[1][0]));
type Zero = Size<zero>;
function same(a: Zero): Size<0> { return new Size<0>(); }
export function run(): int32 { return rows[1][0]; }