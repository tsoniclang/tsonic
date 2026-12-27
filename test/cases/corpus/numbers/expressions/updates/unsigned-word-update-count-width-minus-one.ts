export function f(): int32 {
    let bits: uint32 = 1;
    const count: uint32 = 31;
    bits <<= count;
    return int32(bits / 2);
}