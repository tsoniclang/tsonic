function same<I extends int32 | float32>(x: I): I { return (I)(x); }
export function run(): int32 {
    return same<int32>(2) + int32(same<float32>(3.5));
}
