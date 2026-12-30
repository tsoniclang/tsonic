import { comptime } from "lang:comptime";
function read<M extends comptime<uint8>>(): uint8 { return M; }
function narrow<N extends comptime<uint32>>(): uint8 {
    const item = uint8(N);
    return read<item>();
}
export function run(): int32 { return int32(narrow<256>()); }
