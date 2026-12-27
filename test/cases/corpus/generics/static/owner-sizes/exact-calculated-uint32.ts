function show<N extends comptime<int32>>(): int32 { return 1; }
function show<N extends comptime<uint32>>(): int32 { return 2; }
export function run(): int32 {
    const n: uint32 = 2; const next = n + 1;
    return show<next>();
}