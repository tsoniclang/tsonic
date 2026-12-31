class A {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Left {
    p: borrow<A, p>;
    inner: origins<Right[], inner>;
    constructor(p: A, inner: owned<Right[]>) {
        this.p = p;
        this.inner = move(inner);
    }
}
class Right {
    m: int32;
    inner: origins<Left[], inner>;
    constructor(m: int32, inner: owned<Left[]>) {
        this.m = m;
        this.inner = move(inner);
    }
}
export function run(): int32 {
    const a = new A(3);
    const left = new Left(a, [new Right(2, [new Left(a, [])])]);
    return left.inner[0].inner[0].p.n + left.inner[0].m;
}
