const BIG: boolean = true;
function offset<N extends comptime<int32>>(): int32 { return N; }
export function run(): int32 {
    const k = BIG ? -1 : 2;
    const a = offset<k>();
    return k;
}