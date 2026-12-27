interface Mark<T> {}
class Sample implements Mark<int32>, Mark<string> {}
interface Mapper<T> { apply<U extends Mark<T>>(value: U): void; }
class First implements Mapper<int32>, Mapper<string> {
    apply<Item>(sample:Item): void {}
}
class Second implements Mapper<string>, Mapper<int32> {
    apply<Other>(sample:Other): void {}
}
function invoke<X extends Mapper<string>&Mapper<int32>>(mapper:X, value:Sample): void {
    mapper.apply(value);
}
function run(first:First, second:Second, sample:Sample): void {
    invoke(first, sample);
    invoke(second, sample);
}export function main(): void {}