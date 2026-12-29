interface I<X> {}
class Good implements I<string> {}
class Other implements I<boolean> {}
class Box<T extends I<U>, U> {}
function matches(x: Box<Good, string> | Box<Other, boolean>): boolean {
    return is<Box<Good, _>>(x);
}
export function run(flag: boolean): boolean {
    if (flag) return matches(new Box<Good, string>());
    return matches(new Box<Other, boolean>());
}