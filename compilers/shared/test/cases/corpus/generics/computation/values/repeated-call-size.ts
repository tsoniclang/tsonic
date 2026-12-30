import { comptime } from "lang:comptime";
function two(n: uint32): uint32 {
    return n + n;
}
function build<N extends comptime<uint32>>(): uint32 {
    const a = new int32[two(N)]();
    const b = new int32[two(N)]();
    let cells = move(a);
    cells = move(b);
    return cells.slice(0).len();
}
export function run(): int32 {
    return int32(build<3>());
}
