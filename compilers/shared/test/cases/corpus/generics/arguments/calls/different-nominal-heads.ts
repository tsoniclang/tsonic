class Box<T> {}
class Wrap<T> {}
class Tag<F extends typefn<1>> {}
function tag<F extends typefn<1>, T>(value: F<T>): Tag<F> { return new Tag<F>(); }
function pick(x: Tag<Box>): int32 { return 1; }
function pick(x: Tag<Wrap>): int32 { return 2; }
export function run(): int32 {
    const value = new Box<boolean>();
    return 100 * pick(tag<Box>(value)) + 10 * pick(tag<Wrap>(new Wrap<boolean>())) + pick(tag<Box, boolean>(value));
}
