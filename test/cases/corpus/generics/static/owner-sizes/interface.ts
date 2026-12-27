interface Window<W extends comptime<uint32>> { read(a: int32[W]): uint32; }
class Ring<N extends comptime<uint32>> implements Window<Ring.width> {
    static readonly width = N * 2;
    read(a: int32[Ring.width]): uint32 { return a.slice(0).count; }
}
function capacity(window: Window<4>): uint32 { return window.read([9, 8, 7, 6]); }
export function run(n: uint32): uint32 { return capacity(new Ring<2>()) + n; }