import { typefn } from "lang:comptime";

class Box<T> {}
class Other<T> {}
function both<F extends typefn<1>, X>(x: F<X>, y: F<X>): int32 {
    return 7;
}

export function run(): int32 {
    return both(new Box<int32>(), new Other<int32>());
}
