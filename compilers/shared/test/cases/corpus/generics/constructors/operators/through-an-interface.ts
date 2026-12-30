class Vec<T> {
    x: origins<T, x>; y: origins<T, y>; constructor(x: owned<T>, y: owned<T>) { this.x = move(x); this.y = move(y); }
    static [operators.add]<T extends Add & Copy>(l: Vec<T>, r: Vec<T>): origins<Vec<T>, never> { return new Vec<T>(l.x + r.x, l.y + r.y); }
}
interface Ops<F extends typefn<1>> {
    add<T extends Add & Copy>(a: F<T>, b: F<T>): origins<F<T>, never>;
    map<T extends Copy, U>(a: F<T>, change: (x: T) => origins<U, never>): origins<F<U>, never>;
}
class VecOps implements Ops<Vec> {
    constructor() {}
    add<T extends Add & Copy>(a: Vec<T>, b: Vec<T>): origins<Vec<T>, never> { return a + b; }
    map<T extends Copy, U>(a: Vec<T>, change: (x: T) => origins<U, never>): origins<Vec<U>, never> { return new Vec<U>(change(a.x), change(a.y)); }
}
function sumThenChange<F extends typefn<1>, O extends Ops<F>, T extends Add & Copy, U>(
    ops: O, a: F<T>, b: F<T>, change: (x: T) => origins<U, never>
): origins<F<U>, never> {
    const sum = ops.add<T>(a, b);
    return ops.map<T, U>(sum, change);
}
export function run(): string {
    const r = sumThenChange<Vec, VecOps, int32, string>(new VecOps(), new Vec<int32>(1, 2), new Vec<int32>(3, 4), n => `${n}`);
    const s = r + new Vec<string>("6|6", "4");
    return s.x + s.y;
}
