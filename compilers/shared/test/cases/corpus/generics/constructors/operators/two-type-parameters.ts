class Vec<T> {
    x: origins<T, x>; y: origins<T, y>; constructor(x: owned<T>, y: owned<T>) { this.x = move(x); this.y = move(y); }
    static [operators.add]<T extends Add & Copy>(l: Vec<T>, r: Vec<T>): origins<Vec<T>, never> { return new Vec<T>(l.x + r.x, l.y + r.y); }
}
function sumThenChange<V extends Add, W>(a: V, b: V, change: (v: V) => origins<W, never>): origins<W, never> {
    const sum = a + b;
    return change(sum);
}
export function run(): string {
    const r = sumThenChange(new Vec<int32>(1, 2), new Vec<int32>(3, 4), v => new Vec<string>(`${v.x}`, `${v.y}`));
    return r.x + r.y;
}
