import { typefn } from "lang:comptime";

class Box<T> {}

function see<F extends typefn<1>, X>(x: F<X>): int32 {
    return 7;
}

export function run(): int32 {
    return see(new Box<int32>());
}
