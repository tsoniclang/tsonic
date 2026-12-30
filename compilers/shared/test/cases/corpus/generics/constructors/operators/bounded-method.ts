class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
interface Zip<F extends typefn<1>> { sum<T extends Add & Copy>(a: F<T>, b: F<T>): T; }
class BoxZip implements Zip<Box> { constructor() {} sum<T extends Add & Copy>(a: Box<T>, b: Box<T>): T { return a.item + b.item; } }
function plus<F extends typefn<1>, Z extends Zip<F>, T extends Add & Copy>(z: Z, a: F<T>, b: F<T>): T { return z.sum<T>(a, b); }
export function run(): int32 {
    return plus<Box, BoxZip, int32>(new BoxZip(), new Box<int32>(1), new Box<int32>(3));
}
