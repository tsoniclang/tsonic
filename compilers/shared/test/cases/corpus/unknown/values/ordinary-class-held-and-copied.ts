class Unknown implements Copy {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
export function run(n: int32): int32 {
    const x = new Unknown(n);
    let y = x;
    y.n += 1;
    return x.n + y.n;
}
