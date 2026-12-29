type Bounds = { width: int32, height: int32 };
function area(item: Bounds): int32 { return item.width * item.height; }
class Tile<N extends comptime<int32>> {
    static readonly size: Bounds = { width: N, height: N + 1 };
    static readonly other = area(Tile.size) + 1;
    read(): int32 { return area(Tile.size); }
    readOther(): int32 { return Tile.other; }
}
export function direct(): int32 { return new Tile<2>().read() * 100 + new Tile<5>().read(); }
export function through(): int32 { return new Tile<2>().readOther() * 100 + new Tile<5>().readOther(); }