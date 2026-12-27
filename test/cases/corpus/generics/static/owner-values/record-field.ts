class Sheet<N extends comptime<int32>> {
    static readonly item = { metrics: { width: N + 1 } };
    static readonly other = Sheet.item.metrics.width * 2;
    read(): int32 { return Sheet.item.metrics.width; }
    readOther(): int32 { return Sheet.other; }
}
export function direct(): int32 { return new Sheet<2>().read() * 100 + new Sheet<5>().read(); }
export function through(): int32 { return new Sheet<2>().readOther() * 100 + new Sheet<5>().readOther(); }