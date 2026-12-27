type Row<N extends comptime<uint32>> = { xs: int32[N] };
function second<N extends comptime<uint32>>(row: Row<N>): int32 { const { xs: [a, , ] } = row; return a; }
export function run(): int32 { const one: Row<1> = { xs: [4] }; const two: Row<2> = { xs: [4, 5] }; return second<1>(one) + second<2>(two); }