function absent(n: int32): null { if (n === 0) throw new Error("zero"); return null; }
class Missing<N extends comptime<int32>> {
    static readonly value: null = absent(N);
    static readonly other = Missing.value === null ? N + 1 : 0;
    read(): int32 { return Missing.value === null ? N : 0; }
    readOther(): int32 { return Missing.other; }
}
export function direct(): int32 { return new Missing<2>().read() * 100 + new Missing<5>().read(); }
export function through(): int32 { return new Missing<2>().readOther() * 100 + new Missing<5>().readOther(); }