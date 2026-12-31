function convert<T extends float32 | uint8>(): T { return T(300.5); }
export function run(): int32 {
    const n = int32(convert<float32>());
    try { return int32(convert<uint8>()); } catch (e) { return n; }
}
