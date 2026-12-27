class C {
    a: int32;
    b: int32;
    c: int32;
    d: int32;

    constructor(a: int32, b: int32, c: int32, d: int32) {
        this.a = a;
        this.b = b;
        this.c = c;
        this.d = d;
    }
}

export function fourFields(count: int32): int32 {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        const value = new C(i, i + 1, i ^ 31, i - 1);
        sum += (value.a + value.b) ^ (value.c + value.d);
    }
    return sum;
}
