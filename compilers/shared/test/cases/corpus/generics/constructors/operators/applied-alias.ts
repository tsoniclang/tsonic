class Vec<T extends Add & Multiply & Copy> {
    x: T;
    y: T;
    constructor(x: T, y: T) { this.x = x; this.y = y; }
    static [operators.add]<T extends Add & Multiply & Copy>(a: Vec<T>, b: Vec<T>): Vec<T> {
        return new Vec<T>(a.x + b.x, a.y + b.y);
    }
}
type Whole<F extends typefn<[Add & Multiply & Copy]>> = F<int32>;
function plus<V extends Add>(a: V, b: V): V { return a + b; }
export function run(): int32 { return plus<Whole<Vec>>(new Vec<int32>(1, 0), new Vec<int32>(3, 0)).x; }
