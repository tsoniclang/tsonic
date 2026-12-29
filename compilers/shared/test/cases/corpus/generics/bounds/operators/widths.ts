function sub<T extends Subtract>(x: T, y: T): T { return x - y; }
export function run(): int32 {
    return int32(sub<int8>(7, 2)) + int32(sub<uint16>(400, 100)) + int32(sub<float64>(10.5, 3.5));
}
