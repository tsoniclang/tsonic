class Vec<T> {
    x: origins<T, x>; y: origins<T, y>; constructor(x: owned<T>, y: owned<T>) { this.x = move(x); this.y = move(y); }
    static [operators.add]<T extends Add & Copy>(l: Vec<T>, r: Vec<T>): origins<Vec<T>, never> { return new Vec<T>(l.x + r.x, l.y + r.y); }
}
function sumThenChange<F extends typefn<1>, T, U>(
    a: F<T>, b: F<T>, add: (a: F<T>, b: F<T>) => origins<F<T>, never>, change: (v: F<T>) => origins<F<U>, never>
): origins<F<U>, never> {
    const sum = add(a, b);
    return change(sum);
}
export function run(): string {
    const r = sumThenChange<Vec, int32, string>(new Vec<int32>(1, 2), new Vec<int32>(3, 4), (a, b) => a + b, v => new Vec<string>(`${v.x}`, `${v.y}`));
    return r.x + r.y;
}
