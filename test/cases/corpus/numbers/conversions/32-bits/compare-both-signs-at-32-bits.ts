type Id<T> = T;
function same<T extends ImplicitlyCopyable>(n: Id<T>): T { return copy(n); }
export function run(): boolean {
    const low: int32 = -2147483648;
    const high: uint32 = 4294967295;
    const a = same<int32>(low);
    const b = same<uint32>(high);
    return a === low && b === high && int32(a + int32(2147483647)) === -1
        && int32(b - uint32(4294967294)) === 1;
}