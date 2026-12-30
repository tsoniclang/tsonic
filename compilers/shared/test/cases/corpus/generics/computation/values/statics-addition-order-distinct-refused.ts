import { comptime } from "lang:comptime";

function build<N extends comptime<uint32>>(): int32 {
    const a = N + 1;
    const b = 1 + N;
    let xs = new int32[a]();
    let ys: int32[b] = move(xs);
    return int32(ys.slice(0).len());
}

export function run(): int32 {
    return build<3>();
}
