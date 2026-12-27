export function read(n: uint32): uint32 {
    const row = new uint8[n]();
    return row.slice(0).count;
}