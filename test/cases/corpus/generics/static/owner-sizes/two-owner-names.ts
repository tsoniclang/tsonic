class Page<N extends comptime<uint32>> {
    static readonly size = N * 2;
    create(): int32[Page.size] { return new int32[Page.size](); }
}
class Pair<N extends comptime<uint32>> {
    static readonly size = N + 1;
    create(): int32[Pair.size] { return new int32[Pair.size](); }
}
export function first(): uint32 {
    const p: int32[6] = new Page<3>().create();
    const q: int32[4] = new Pair<3>().create();
    return p.slice(0).count * 10 + q.slice(0).count;
}
export function second(): uint32 {
    const p: int32[4] = new Page<2>().create();
    const q: int32[4] = new Pair<3>().create();
    return p.slice(0).count * 10 + q.slice(0).count;
}