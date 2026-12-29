const BIG: boolean = true;
function show(n: int32): string { return "int"; }
function show(n: uint32): string { return "uint"; }
function size<N extends comptime<uint32>>(): uint32 { return N; }
class Tile { static readonly n = BIG ? 2 : 5; }
export function run(): string {
    const result = size<Tile.n>();
    return show(Tile.n);
}