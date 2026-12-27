type Id<T> = T;
function same<T extends ImplicitlyCopyable>(n: Id<T>): T { return copy(n); }
export function run(): boolean {
    const low: int64 = -9223372036854775808;
    const high: uint64 = 18446744073709551615;
    const a = same<int64>(low);
    const b = same<uint64>(high);
    return a === low && b === high && int32(a + int64(9223372036854775807)) === -1
        && int32(b - uint64(18446744073709551614)) === 1;
}