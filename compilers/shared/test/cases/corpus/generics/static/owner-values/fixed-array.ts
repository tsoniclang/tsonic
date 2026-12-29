function total(row: int32[2]): int32 { return row[0] + row[1]; }
class Pair<N extends comptime<int32>> {
    static readonly items: int32[2] = [N, N + 1];
    static readonly other = total(Pair.items) + 1;
    read(): int32 { return Pair.items[0] + Pair.items[1]; }
    readOther(): int32 { return Pair.other; }
}
export function direct(): int32 { return new Pair<2>().read() * 100 + new Pair<5>().read(); }
export function through(): int32 { return new Pair<2>().readOther() * 100 + new Pair<5>().readOther(); }