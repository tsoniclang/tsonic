class Units<N extends comptime<int32>> {
    static readonly value = N + 1;
    static readonly other = Units.value * 3;
    read(): int32 { return Units.value; }
    readOther(): int32 { return Units.other; }
}
export function direct(): int32 { return new Units<2>().read() * 100 + new Units<5>().read(); }
export function through(): int32 { return new Units<2>().readOther() * 100 + new Units<5>().readOther(); }