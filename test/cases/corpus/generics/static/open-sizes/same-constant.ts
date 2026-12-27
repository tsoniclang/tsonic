function nonzero<N extends comptime<uint32>>(offset: uint32): uint32 {
    return N + offset;
}
function batch<N extends comptime<uint32>>(offset: uint32): uint32 {
    const size = N * 2;
    return nonzero<size>(offset);
}
function wide<N extends comptime<uint32>>(offset: uint32): uint32 {
    const size = N + 2;
    return nonzero<size>(offset);
}
export function read(i: uint32): uint32 { return batch<4>(i) + wide<6>(i) + nonzero<8>(i); }