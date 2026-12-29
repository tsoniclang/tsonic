class Box<T> {}
type Wrap<T>=Box<T>;
function probe<F extends typefn<1>, T, N extends comptime<uint32>>(value: F<T>): int32 {
    is<F<T>>(value);
    return int32(1) << N;
}function run(value:Box<boolean>,other:Box<int32>):void {
        probe<Box, boolean, 3>(value);
        probe<Wrap, boolean, 3>(value);
        probe<Box, boolean, 4>(value);
        probe<Box, int32, 3>(other);
        probe<Box, boolean, 3>(value);
    }export function main(): void {}