type Id<T> = T;
function same<T extends ImplicitlyCopyable>(n: Id<T>): T { return copy(n); }
export function run(): boolean {
    const low: int16 = -32768;
    const high: uint16 = 65535;
    const a = same<int16>(low);
    const b = same<uint16>(high);
    return a === low && b === high && int32(a + int16(32767)) === -1
        && int32(b - uint16(65534)) === 1;
}