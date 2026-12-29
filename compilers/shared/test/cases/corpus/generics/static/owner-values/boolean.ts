class Flag<N extends comptime<int32>> {
    static readonly value = N === 2;
    static readonly other = !Flag.value;
    read(): int32 { return Flag.value ? 1 : 0; }
    readOther(): int32 { return Flag.other ? 1 : 0; }
}
export function direct(): int32 { return new Flag<2>().read() * 100 + new Flag<5>().read(); }
export function through(): int32 { return new Flag<2>().readOther() * 100 + new Flag<5>().readOther(); }