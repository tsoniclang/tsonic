class Box<T> {}
type Wrap<T>=Box<T>;
function probe<F extends typefn<1>, T, N extends comptime<uint32>>(value: F<T>): int32 {
    is<F<T>>(value);
    return int32(1) << N;
}function run(value:Box<boolean>):void{probe<Wrap, boolean, 3>(value);probe<Box, boolean, 32>(value);}export function main(): void {}