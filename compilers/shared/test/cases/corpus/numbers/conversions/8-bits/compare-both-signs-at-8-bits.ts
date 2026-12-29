type Id<T> = T;
function same<T extends Copy>(n: Id<T>): T { return n.clone(); }
export function run(): boolean {
    const low: int8 = -128;
    const high: uint8 = 255;
    const a = same<int8>(low);
    const b = same<uint8>(high);
    return a === low && b === high && int32(a + int8(127)) === -1
        && int32(b - uint8(254)) === 1;
}