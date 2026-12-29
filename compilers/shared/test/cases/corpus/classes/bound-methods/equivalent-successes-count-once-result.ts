interface Mark<T> {}
class Sample implements Mark<int32>, Mark<string> {}
interface Mapper<T> { apply<U extends Mark<T>>(value: U): int32; }
class First implements Mapper<int32>, Mapper<string> {
    apply<Item>(sample:Item): int32 { return 11; }
}
class Second implements Mapper<string>, Mapper<int32> {
    apply<Other>(sample:Other): int32 { return 13; }
}
function invoke<X extends Mapper<string>&Mapper<int32>>(mapper:X, value:Sample): int32 {
    return mapper.apply(value);
}
export function run(flag:boolean): int32 {
    let first = new First();
    let second = new Second();
    let sample = new Sample();
    if (flag) return invoke(first, sample);
    return invoke(second, sample);
}