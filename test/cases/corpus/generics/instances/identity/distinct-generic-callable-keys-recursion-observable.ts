class R<T> {
    constructor() {}
    first(n: int32): int32 {
        if (n <= 0) return is<R<int32>>(this) ? 10 : 11;
        return this.second(n - 1);
    }
    second(n: int32): int32 {
        if (n <= 0) return is<R<int32>>(this) ? 20 : 21;
        return this.first(n - 1);
    }
}
function start(a: R<boolean>, b: R<int32>, bn: int32, an: int32): int32 {
    let x = b.first(bn);
    let y = a.first(an);
    let z = b.first(1);
    return x * 10000 + y * 100 + z;
}

export function run(bn: int32, an: int32): int32 {
    let a: R<boolean> = new R<boolean>();
    let b: R<int32> = new R<int32>();
    return start(a, b, bn, an);
}