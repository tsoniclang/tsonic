const BIG: boolean = true;
function size<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): int32 {
    const n = BIG ? 3000000000 : 5;
    const a = size<n>();
    return 0;
}