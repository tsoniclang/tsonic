class C {
    constructor(a, b, c, d) {
        this.a = a;
        this.b = b;
        this.c = c;
        this.d = d;
    }
}

export function fourFields(count) {
    let sum = 0;
    for (let i = 0; i < count; i++) {
        const value = new C(i, (i + 1) | 0, i ^ 31, (i - 1) | 0);
        sum = (sum + ((value.a + value.b) ^ (value.c + value.d))) | 0;
    }
    return sum;
}
