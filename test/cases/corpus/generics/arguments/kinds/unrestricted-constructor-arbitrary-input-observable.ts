type Apply<F extends typefn<1>, T> = F<T>;
interface Drawable { draw(): int32; }
class Pixel implements ImplicitlyCopyable, Drawable {
    v: int32;
    constructor(v: int32) { this.v = v; }
    draw(): int32 { return this.v; }
}

class Pair<A, B extends Drawable> {
    base: int32;
    constructor(base: int32) { this.base = base; }
    total(a: A, b: B): int32 { return this.base + b.draw(); }
}
type Fixed<T> = Pair<T, Pixel>;
type Result = Apply<Fixed, boolean>;

export function run(n: int32): int32 {
    let r: Result = new Pair<boolean, Pixel>(n);
    return r.total(true, new Pixel(n + 2));
}