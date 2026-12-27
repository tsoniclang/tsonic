class Box<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}
class Pair<A, B> {
    second: B;
    constructor(second: owned<B>) { this.second = move(second); }
}
type Twice<F extends typefn<1>, T> = F<F<T>>;
type WithText<T> = Pair<string, T>;
export function boxed(value: Twice<Box, int32>): int32 { return value.item.item; }
export function named(value: Twice<WithText, int32>): int32 { return value.second.second; }
export function boxedValue(): int32 {
    const inner: Box<int32> = new Box<int32>(42);
    const outer: Twice<Box, int32> = new Box<Box<int32>>(move(inner));
    return boxed(outer);
}
export function namedValue(): int32 {
    const inner: WithText<int32> = new Pair<string, int32>(11);
    const outer: Twice<WithText, int32> = new Pair<string, WithText<int32>>(move(inner));
    return named(outer);
}