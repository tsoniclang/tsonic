function show<N extends comptime<int32>>(): int32 { return 1; }
function show<N extends comptime<uint32>>(): int32 { return 2; }
const n: uint32 = 2;
export function run(): int32 {
    return show<n>();
}