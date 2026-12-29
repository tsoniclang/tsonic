class Matrix {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
}
class View {
    readonly data: borrow<Matrix, data>;
    constructor(data: Matrix) { this.data = data; }
    static [operators.add](a: View, b: View): origins<View, a> { return new View(a.data); }
}
function need<L extends Add<L, View>>(x: L): void {}
export function run(): void {
    const a = new Matrix(9);
    const v = new View(a);
    need<View>(v);
}
