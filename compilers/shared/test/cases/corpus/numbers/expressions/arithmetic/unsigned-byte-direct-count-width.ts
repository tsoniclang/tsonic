export function f(): int32 {
    let bits: uint8 = 1;
    const count: uint32 = 8;
    return int32(bits << count);
}