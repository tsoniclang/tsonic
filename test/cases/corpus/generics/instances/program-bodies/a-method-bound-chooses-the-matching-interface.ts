interface Mark<T> {}
class Sample implements Mark<int32> {}
interface Mapper<T> { apply<U extends Mark<T>>(value: U): int32; }
class Both implements Mapper<int32>, Mapper<string> {
    apply<U>(value: U): int32 { return 21; }
}
function first<X extends Mapper<int32> & Mapper<string>>(item: X): int32 {
    return item.apply(new Sample());
}
function second<X extends Mapper<string> & Mapper<int32>>(item: X): int32 {
    return item.apply(new Sample());
}
export function run(): int32 { return first(new Both()) + second(new Both()); }