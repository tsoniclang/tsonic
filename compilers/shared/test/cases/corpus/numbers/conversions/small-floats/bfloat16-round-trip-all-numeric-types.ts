export function check(x: bfloat16): boolean {
    const i8: int8 = int8(x);
    const u8: uint8 = uint8(x);
    const i16: int16 = int16(x);
    const u16: uint16 = uint16(x);
    const i32: int32 = int32(x);
    const u32: uint32 = uint32(x);
    const i64: int64 = int64(x);
    const u64: uint64 = uint64(x);
    const f16: float16 = float16(x);
    const f32: float32 = float32(x);
    const f64: float64 = float64(x);
    return bfloat16(i8) === x &&
        bfloat16(u8) === x &&
        bfloat16(i16) === x &&
        bfloat16(u16) === x &&
        bfloat16(i32) === x &&
        bfloat16(u32) === x &&
        bfloat16(i64) === x &&
        bfloat16(u64) === x &&
        bfloat16(f16) === x &&
        bfloat16(f32) === x &&
        bfloat16(f64) === x;
}
export function run(): boolean { return comptime(check(bfloat16(17))); }