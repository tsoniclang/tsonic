class C {}
class Only<X extends int32> {}
type A<F extends typefn<[int32 | C]>> = int32;
type B = A<Only>;
