function show<N extends comptime<int32>>(): int32 { return 1; }
function show<N extends comptime<uint32>>(): int32 { return 2; }
export function run(): int32 {
    const n: int32 = 2;
    return show<n>();
}