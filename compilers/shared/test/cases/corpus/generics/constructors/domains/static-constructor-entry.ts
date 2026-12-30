import { comptime, typefn } from "lang:comptime";

class Buffer<N extends comptime<uint32>> {}
type Four<F extends typefn<[N: comptime<uint32>]>> = F<4>;

function answer(x: Four<Buffer>): int32 {
    return 7;
}

export function run(): int32 {
    return answer(new Buffer<4>());
}
