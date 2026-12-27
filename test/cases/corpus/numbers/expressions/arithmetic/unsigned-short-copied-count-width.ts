export function f(): int32 {
    const bits: uint16 = 1;
    const count: uint32 = 16;
    const amount: uint32 = count;
    return int32(bits << amount);
}