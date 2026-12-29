type Input<T> = T;
interface Mapper<T> { apply<F extends typefn<1>>(value: F<T>): int32; }
class Both implements Mapper<int32>, Mapper<string> {
    apply<F extends typefn<1>>(value: F<int32>): int32 { return 7; }
    apply<F extends typefn<1>>(value: F<string>): int32 { return 8; }
}
function use<X extends Mapper<int32> & Mapper<string>>(item: X): int32 {
    return 10 * item.apply<Input>(1) + item.apply<Input>("a");
}
export function run(): int32 { return use(new Both()); }