function whole<T extends int8 | int32>(): T { return T(-3.7); }
export function run(): int32 {
    return int32(whole<int8>()) + whole<int32>();
}
