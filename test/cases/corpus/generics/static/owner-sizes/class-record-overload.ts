function show<K extends comptime<int32>>(): uint32 { return 1; }
function show<K extends comptime<uint32>>(): uint32 { return 2; }
class M<N extends comptime<uint32>> {
    static readonly s: { h: uint32 } = { h: N + 1 };
    pick(): uint32 { return show<M.s.h>(); }
}
export function run(): uint32 { return new M<4>().pick(); }