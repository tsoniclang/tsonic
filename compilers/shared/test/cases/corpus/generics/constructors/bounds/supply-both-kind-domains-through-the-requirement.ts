interface Ordered { rank(): int32; }
interface I { m<F extends typefn<[Ordered]>>(): int32; }
class Box<T extends Ordered> {}
class Any<T> {}
class Tag<F extends typefn<[Ordered]>> {}
class C implements I {
    m<G extends typefn<[Ordered]>>(): int32 {
        const tag = new Tag<G>();
        return is<Tag<Box>>(tag) ? 1 : 2;
    }
}
function read<X extends I>(c: X): int32 { return c.m<Box>() * 10 + c.m<Any>(); }
export function run(): int32 { return read(new C()); }