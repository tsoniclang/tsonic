class Matrix {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
}
class View implements Add<View, Matrix> {
    readonly data: borrow<Matrix, data>;
    constructor(data: Matrix) { this.data = data; }
    static [operators.add](a: View, b: View): Matrix { return new Matrix(a.data.n + b.data.n); }
}
function plus<L extends Add<R, Out>, R, Out>(left: L, right: R): Out { return left + right; }
export function run(): int32 {
    const a = new Matrix(9);
    const b = new Matrix(6);
    return plus(new View(a), new View(b)).n;
}
