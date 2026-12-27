function checkedSize(x: uint32): uint32 {
    if (x === 0) throw new Error("zero");
    return x * 2;
}
function width<N extends comptime<uint32>>(): uint32 {
    const row = new int32[N === 0 ? 4 : checkedSize(N)]();
    return row.slice(0).count;
}
export function run(): uint32 { return width<0>() * 10 + width<3>(); }