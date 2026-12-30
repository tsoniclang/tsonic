import { comptime } from "lang:comptime";

function two(n: uint32): uint32 {
    return n + n;
}

function three(n: uint32): uint32 {
    return n + n + n;
}

function build<N extends comptime<uint32>>(): int32 {
    const a = two(N);
    const b = three(N);
    let xs = new int32[a]();
    let ys: int32[b] = move(xs);
    return int32(ys.slice(0).len());
}

export function run(): int32 {
    return build<3>();
}
