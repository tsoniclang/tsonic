export function f(): int32 {
    const bits: uint16 = 1;
    const count: uint32 = 15;
    const amount: uint32 = count;
    const shifted: uint16 = bits << amount;
    return int32(shifted);
}