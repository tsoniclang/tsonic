class Maybe<N extends comptime<int32>> {
    static readonly value: int32 | null = N === 2 ? null : N;
    static readonly other = Maybe.value ?? 8;
    read(): int32 { return Maybe.value ?? 7; }
    readOther(): int32 { return Maybe.other; }
}
export function direct(): int32 { return new Maybe<2>().read() * 100 + new Maybe<5>().read(); }
export function through(): int32 { return new Maybe<2>().readOther() * 100 + new Maybe<5>().readOther(); }