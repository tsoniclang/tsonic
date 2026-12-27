export function f(): int32 {
    let bits: uint8 = 1;
    const count: uint32 = 7;
    return int32(bits << count);
}