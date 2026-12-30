import { comptime, typefn } from "lang:comptime";

class Box<T> {}
class Buffer<N extends comptime<uint32>> {}
type Four<F extends typefn<[N: comptime<uint32>]>> = F<4>;

type Bad = Four<Box>;

export function run(): int32 {
    return 7;
}
